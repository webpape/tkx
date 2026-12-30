#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  countLines,
  countTokens,
  formatMetrics,
  measureSavings,
  pack,
  unpack,
  type PackMode,
  type TokenMetrics,
  type TokenizerEncoding,
} from '../../core/src/index.js';
import { detectLanguage, outlineSource, patchSymbol, readSymbol, readSymbols, type PatchAction } from '../../ast/src/index.js';
import {
  genApiFromSpec,
  genFromSpec,
  genTestsFromSpec,
  resolveGenTarget,
  type ApiGenTarget,
  type TestGenTarget,
} from '../../gen/src/index.js';
import { runCompactCheck } from './check.js';
import { getSpec, installSkill } from './skills.js';
import { OutlineCache } from './cache.js';

const IGNORE_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'out',
  'target',
  'vendor',
  '.venv',
  'venv',
  '__pycache__',
  '.next',
]);

interface ParsedArgs {
  command: string;
  positionals: string[];
  flags: Record<string, string | boolean>;
}

function parseArgs(argv: string[]): ParsedArgs {
  const [command = 'help', ...rest] = argv;
  const positionals: string[] = [];
  const flags: Record<string, string | boolean> = {};

  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    if (arg === '--') {
      positionals.push(...rest.slice(i + 1));
      break;
    }
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      if (eq !== -1) {
        flags[arg.slice(2, eq)] = arg.slice(eq + 1);
      } else {
        const key = arg.slice(2);
        const next = rest[i + 1];
        if (next && !next.startsWith('-')) {
          if (
            key === 'mode' ||
            key === 'lang' ||
            key === 'limit' ||
            key === 'enc' ||
            key === 'encoding' ||
            key === 'in' ||
            key === 'out' ||
            key === 'variant' ||
            key === 'max-files'
          ) {
            flags[key] = next;
            i++;
          } else {
            flags[key] = true;
          }
        } else {
          flags[key] = true;
        }
      }
    } else if (arg === '-') {
      positionals.push('-');
    } else if (arg.startsWith('-')) {
      const short = arg.slice(1);
      if (short === 'm' && rest[i + 1]) {
        flags.mode = rest[++i];
      } else if (short === 'l' && rest[i + 1]) {
        flags.lang = rest[++i];
      } else if (short === 'h') {
        flags.help = true;
      } else {
        flags[short] = true;
      }
    } else {
      positionals.push(arg);
    }
  }

  return { command, positionals, flags };
}

function readInput(fileArg?: string): { content: string; label: string } {
  if (!fileArg || fileArg === '-') {
    const content = fs.readFileSync(0, 'utf8');
    return { content, label: '<stdin>' };
  }
  const abs = path.resolve(fileArg);
  return { content: fs.readFileSync(abs, 'utf8'), label: fileArg };
}

function collectSourceFiles(target: string, maxFiles = 500): string[] {
  const abs = path.resolve(target);
  const stat = fs.statSync(abs);
  if (stat.isFile()) return [target];

  // Prefer `git ls-files` so nested .gitignore rules are respected faithfully.
  const git = spawnSync(
    'git',
    ['ls-files', '--cached', '--others', '--exclude-standard', '--', target],
    { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 }
  );
  if (git.status === 0 && git.stdout.trim()) {
    const files: string[] = [];
    const seen = new Set<string>();
    for (const line of git.stdout.split(/\r?\n/)) {
      const rel = line.trim();
      if (!rel || seen.has(rel)) continue;
      if (!fs.existsSync(path.resolve(rel)) || !fs.statSync(path.resolve(rel)).isFile()) continue;
      if (!detectLanguage(rel)) continue;
      seen.add(rel);
      files.push(rel);
      if (files.length >= maxFiles) break;
    }
    if (files.length > 0) return files.sort();
  }

  const files: string[] = [];
  const walk = (dir: string) => {
    if (files.length >= maxFiles) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (files.length >= maxFiles) return;
      if (entry.isDirectory()) {
        if (IGNORE_DIRS.has(entry.name)) continue;
        walk(path.join(dir, entry.name));
      } else if (entry.isFile()) {
        const full = path.join(dir, entry.name);
        if (detectLanguage(full)) {
          files.push(path.relative(process.cwd(), full) || full);
        }
      }
    }
  };
  walk(abs);
  return files.sort();
}

function collectChangedFiles(maxFiles = 500): string[] {
  const diff = spawnSync('git', ['diff', '--name-only', 'HEAD'], { encoding: 'utf8' });
  const untracked = spawnSync('git', ['ls-files', '--others', '--exclude-standard'], { encoding: 'utf8' });
  if (diff.status !== 0 && untracked.status !== 0) {
    throw new Error('Not inside a git repository (cannot use --changed)');
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of `${diff.stdout ?? ''}\n${untracked.stdout ?? ''}`.split(/\r?\n/)) {
    const rel = raw.trim();
    if (!rel || seen.has(rel)) continue;
    const full = path.resolve(rel);
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) continue;
    if (!detectLanguage(rel)) continue;
    seen.add(rel);
    out.push(rel);
    if (out.length >= maxFiles) break;
  }
  return out.sort();
}

function getEncoding(flags: Record<string, string | boolean>): TokenizerEncoding {
  const enc = String(flags.encoding ?? flags.enc ?? 'o200k_base');
  return enc === 'cl100k_base' ? 'cl100k_base' : 'o200k_base';
}

function printJson(value: unknown): void {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

async function main(): Promise<void> {
  const { command, positionals, flags } = parseArgs(process.argv.slice(2));
  const encoding = getEncoding(flags);
  const asJson = Boolean(flags.json);
  const showStats = Boolean(flags.stats);

  if (command === 'help' || command === '--help' || command === '-h' || flags.help) {
    process.stdout.write(`${getSpec()}\n`);
    return;
  }

  if (command === 'spec') {
    const text = getSpec(positionals[0]);
    if (asJson) printJson({ topic: positionals[0] ?? 'all', spec: text });
    else process.stdout.write(`${text}\n`);
    return;
  }

  if (command === 'skills') {
    const action = positionals[0];
    if (action !== 'install') {
      throw new Error('Usage: tkx skills install [dir] [--global] [--claude]');
    }
    const res = installSkill({
      targetDir: positionals[1],
      global: Boolean(flags.global),
      claude: Boolean(flags.claude),
    });
    if (asJson) printJson(res);
    else process.stdout.write(`Installed tkx skill → ${res.dest} (${res.bytes} bytes)\n`);
    return;
  }

  if (command === 'pack') {
    const { content, label } = readInput(positionals[0]);
    const mode = (flags.mode as PackMode | undefined) ?? 'auto';
    const limit = flags.limit ? Number(flags.limit) : undefined;
    const res = pack(content, {
      mode,
      force: Boolean(flags.force),
      limit: Number.isFinite(limit) ? limit : undefined,
      keepTime: Boolean(flags['keep-time']),
      trimVendorFrames: flags['keep-vendor'] ? false : true,
      encoding,
    });

    if (asJson) {
      printJson({ file: label, mode: res.mode, lossless: res.lossless, metrics: res.metrics, output: res.output });
    } else {
      process.stdout.write(`${res.output}\n`);
      if (showStats) {
        process.stderr.write(`${formatMetrics(res.metrics, `${res.mode}${res.lossless ? '' : ', lossy'}`)}\n`);
      }
    }
    return;
  }

  if (command === 'unpack') {
    const { content } = readInput(positionals[0]);
    const out = unpack(content, !flags.minify);
    process.stdout.write(`${out}\n`);
    return;
  }

  if (command === 'cache') {
    const action = positionals[0] ?? 'stats';
    const cache = new OutlineCache();
    if (action === 'clear') {
      const res = cache.clear();
      if (asJson) printJson(res);
      else process.stdout.write(`Cleared ${res.removedEntries} cached entries (${res.path})\n`);
      return;
    }
    if (action === 'stats') {
      const res = cache.stats();
      if (asJson) printJson(res);
      else process.stdout.write(`tkx cache: ${res.entries} entries, ${(res.bytes / 1024).toFixed(1)} KB (${res.version}) at ${res.path}\n`);
      return;
    }
    throw new Error('Usage: tkx cache [stats|clear]');
  }

  if (command === 'outline') {
    const onlyChanged = Boolean(flags.changed);
    const useCache = !flags['no-cache'];
    const maxFiles = flags['max-files'] ? Number(flags['max-files']) : 500;
    const target = positionals[0] ?? '.';
    if (!onlyChanged && !positionals[0]) {
      throw new Error('Usage: tkx outline <file|dir|--changed> [--lang <l>] [--max-files N] [--no-cache] [--stats] [--json]');
    }
    const explicitLang = typeof flags.lang === 'string' ? flags.lang : undefined;
    const files = onlyChanged
      ? collectChangedFiles(Number.isFinite(maxFiles) ? maxFiles : 500)
      : collectSourceFiles(target, Number.isFinite(maxFiles) ? maxFiles : 500);
    if (files.length === 0) {
      if (onlyChanged) {
        process.stdout.write('No changed supported source files.\n');
        return;
      }
      throw new Error(`No supported source files found in ${target}`);
    }

    const cache = useCache ? new OutlineCache() : null;
    const blocks: string[] = [];
    const results = [];
    let cachedHits = 0;
    let beforeTokens = 0;
    let beforeChars = 0;
    let beforeLines = 0;

    for (const file of files) {
      const abs = path.resolve(file);
      const lang = detectLanguage(file, explicitLang);
      if (!lang) {
        if (files.length === 1) throw new Error(`Unsupported language for ${file} (pass --lang <l>)`);
        continue;
      }

      const stat = fs.statSync(abs);
      const hit = cache?.get(abs, stat.mtimeMs, stat.size, lang);
      if (hit && encoding === 'o200k_base') {
        cachedHits++;
        // Rebase header line path if caller passed a different relative form.
        blocks.push(hit.result.formatted);
        results.push({
          file: hit.result.file,
          language: hit.result.language,
          totalLines: hit.result.totalLines,
          imports: hit.result.imports,
          symbols: hit.result.symbols,
        });
        beforeTokens += hit.sourceTokens;
        beforeChars += hit.sourceChars;
        beforeLines += hit.result.totalLines;
        continue;
      }

      const source = fs.readFileSync(abs, 'utf8');
      const res = await outlineSource(source, lang, file);
      const srcTok = encoding === 'o200k_base' ? countTokens(source, 'o200k_base') : 0;
      if (cache && encoding === 'o200k_base') {
        cache.set(abs, stat.mtimeMs, stat.size, lang, res, srcTok, source.length);
      }
      blocks.push(res.formatted);
      results.push({
        file: res.file,
        language: res.language,
        totalLines: res.totalLines,
        imports: res.imports,
        symbols: res.symbols.map((s) => ({
          kind: s.kind,
          name: s.name,
          qualifiedName: s.qualifiedName,
          signature: s.signature,
          startLine: s.startLine,
          endLine: s.endLine,
          children: s.children.map((c) => ({
            kind: c.kind,
            name: c.name,
            qualifiedName: c.qualifiedName,
            signature: c.signature,
            startLine: c.startLine,
            endLine: c.endLine,
          })),
        })),
      });
      beforeTokens += encoding === 'o200k_base' ? srcTok : countTokens(source, encoding);
      beforeChars += source.length;
      beforeLines += countLines(source);
    }

    cache?.save();

    const output = blocks.join('\n\n');
    const afterTokens = countTokens(output, encoding);
    const savedTokens = beforeTokens - afterTokens;
    const metrics: TokenMetrics = {
      encoding,
      beforeTokens,
      afterTokens,
      savedTokens,
      savingsPct: beforeTokens > 0 ? Math.round((savedTokens / beforeTokens) * 1000) / 10 : 0,
      beforeChars,
      afterChars: output.length,
      beforeLines,
      afterLines: countLines(output),
    };

    if (asJson) {
      printJson({ files: results, cachedHits, metrics, output });
    } else {
      process.stdout.write(`${output}\n`);
      if (showStats) {
        const cacheTag = cachedHits > 0 ? `, ${cachedHits} cached` : '';
        process.stderr.write(
          `${formatMetrics(metrics, `outline (${results.length} file${results.length === 1 ? '' : 's'}${cacheTag})`)}\n`
        );
      }
    }
    return;
  }

  if (command === 'read') {
    const [file, ...symbols] = positionals;
    if (!file || symbols.length === 0) {
      throw new Error('Usage: tkx read <file> <symbol> [symbol2 ...] [--lang <l>] [--json]');
    }
    const explicitLang = typeof flags.lang === 'string' ? flags.lang : undefined;
    const lang = detectLanguage(file, explicitLang);
    if (!lang) throw new Error(`Unsupported language for ${file} (pass --lang <l>)`);
    const source = fs.readFileSync(path.resolve(file), 'utf8');
    if (symbols.length === 1) {
      const res = await readSymbol(source, symbols[0], lang, file);
      if (asJson) printJson(res);
      else process.stdout.write(`${res.formatted}\n`);
      if (!res.found) process.exitCode = 1;
      return;
    }
    const multi = await readSymbols(source, symbols, lang, file);
    if (asJson) printJson(multi);
    else process.stdout.write(`${multi.formatted}\n`);
    if (!multi.allFound) process.exitCode = 1;
    return;
  }

  if (command === 'patch') {
    const [file, symbol] = positionals;
    if (!file || !symbol) {
      throw new Error('Usage: tkx patch <file> <symbol> [--mode replace|before|after|delete] [--in <f>] [--dry-run] [--stats]');
    }
    const action = (typeof flags.mode === 'string' ? flags.mode : 'replace') as PatchAction;
    if (!['replace', 'before', 'after', 'delete'].includes(action)) {
      throw new Error(`Invalid --mode "${action}". Use: replace, before, after, delete`);
    }
    const explicitLang = typeof flags.lang === 'string' ? flags.lang : undefined;
    const lang = detectLanguage(file, explicitLang);
    if (!lang) throw new Error(`Unsupported language for ${file} (pass --lang <l>)`);

    const abs = path.resolve(file);
    const source = fs.readFileSync(abs, 'utf8');
    let content = '';
    if (action !== 'delete') {
      if (typeof flags.in === 'string') {
        content = fs.readFileSync(path.resolve(flags.in), 'utf8');
      } else {
        content = fs.readFileSync(0, 'utf8');
      }
    }

    const res = await patchSymbol(source, symbol, lang, { action, content, file });
    if (!res.found) {
      if (asJson) printJson(res);
      else process.stderr.write(`${res.message}\n`);
      process.exitCode = 1;
      return;
    }

    const dryRun = Boolean(flags['dry-run']);
    if (!dryRun) {
      fs.writeFileSync(abs, res.output, 'utf8');
    }

    // Savings: emitting just the patch content vs re-emitting the entire file.
    const metrics = measureSavings(source, content, encoding);
    if (asJson) {
      printJson({
        file,
        symbol: res.symbol?.qualifiedName,
        action,
        dryRun,
        changed: res.changed,
        removedLines: res.removedLines,
        addedLines: res.addedLines,
        message: res.message,
        outputMetrics: metrics,
      });
    } else {
      process.stdout.write(`${dryRun ? '[dry-run] ' : ''}${res.message}\n`);
      if (showStats) {
        process.stderr.write(`${formatMetrics(metrics, 'patch vs full-file rewrite')}\n`);
      }
    }
    return;
  }

  if (command === 'gen') {
    const [kind, specOrFile] = positionals;
    if (kind !== 'model' && kind !== 'test' && kind !== 'api') {
      throw new Error('Usage: tkx gen model|test|api [spec|file] --lang <l> [--variant <v>] [--out <file>] [--stats]');
    }
    const rawTarget = typeof flags.lang === 'string' ? flags.lang : '';
    if (!rawTarget) {
      throw new Error('Missing --lang <ts|js|py|java|cs|go|rs|php|sql|c|cpp>');
    }
    let spec: string;
    if (!specOrFile || specOrFile === '-') {
      spec = fs.readFileSync(0, 'utf8');
    } else if (!specOrFile.includes('{') && !specOrFile.includes('=>') && !specOrFile.includes('/') && fs.existsSync(path.resolve(specOrFile))) {
      spec = fs.readFileSync(path.resolve(specOrFile), 'utf8');
    } else if (fs.existsSync(path.resolve(specOrFile)) && fs.statSync(path.resolve(specOrFile)).isFile()) {
      spec = fs.readFileSync(path.resolve(specOrFile), 'utf8');
    } else {
      spec = specOrFile;
    }

    const variant = typeof flags.variant === 'string' ? flags.variant : undefined;
    let resolvedTarget: string;
    let code: string;
    let count = 0;

    if (kind === 'model') {
      const res = genFromSpec(spec, rawTarget, variant);
      resolvedTarget = res.target;
      code = res.code;
      count = res.models.length;
    } else if (kind === 'test') {
      const t = resolveGenTarget(rawTarget);
      if (!t || t === 'sql') {
        throw new Error(`Unsupported test target "${rawTarget}". Use: ts, js, py, go, java, cs, rs, php, c, cpp`);
      }
      const res = genTestsFromSpec(spec, t as TestGenTarget);
      resolvedTarget = t;
      code = res.code;
      count = res.suites.length;
    } else {
      const t = resolveGenTarget(rawTarget);
      if (!t || t === 'sql' || t === 'c' || t === 'cpp') {
        throw new Error(`Unsupported api target "${rawTarget}". Use: ts, js, py, go, java, cs, rs, php`);
      }
      const res = genApiFromSpec(spec, t as ApiGenTarget);
      resolvedTarget = t;
      code = res.code;
      count = res.resources.length;
    }

    const metrics = measureSavings(code, spec.trim(), encoding);

    if (typeof flags.out === 'string') {
      const outPath = path.resolve(flags.out);
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, `${code}\n`, 'utf8');
      if (asJson) {
        printJson({ kind, target: resolvedTarget, out: flags.out, count, metrics });
      } else {
        process.stdout.write(`Generated ${count} ${kind}(s) → ${flags.out}\n`);
        if (showStats) {
          process.stderr.write(`${formatMetrics(metrics, `gen ${kind}:${resolvedTarget} (output code→spec)`)}\n`);
        }
      }
      return;
    }

    if (asJson) {
      printJson({ kind, target: resolvedTarget, count, metrics, code });
    } else {
      process.stdout.write(`${code}\n`);
      if (showStats) {
        process.stderr.write(`${formatMetrics(metrics, `gen ${kind}:${resolvedTarget} (output code→spec)`)}\n`);
      }
    }
    return;
  }

  if (command === 'check') {
    const target = positionals[0] ?? '.';
    const explicitLang = typeof flags.lang === 'string' ? flags.lang : undefined;
    const limit = flags.limit ? Number(flags.limit) : undefined;
    const res = runCompactCheck(target, {
      lang: explicitLang,
      limit: Number.isFinite(limit) ? limit : undefined,
      encoding,
    });

    if (asJson) {
      printJson(res);
    } else {
      process.stdout.write(`${res.formatted}\n`);
      if (showStats && !res.ok && res.available) {
        process.stderr.write(`${formatMetrics(res.metrics, `check (${res.tool})`)}\n`);
      }
    }
    if (!res.available) process.exitCode = 2;
    else if (!res.ok) process.exitCode = 1;
    return;
  }

  if (command === 'bench') {
    const { content, label } = readInput(positionals[0]);
    const explicitLang = typeof flags.lang === 'string' ? flags.lang : undefined;
    const requestedMode = typeof flags.mode === 'string' ? flags.mode : 'auto';
    const lang = label !== '<stdin>' ? detectLanguage(label, explicitLang) : explicitLang ? detectLanguage(`x.${explicitLang}`, explicitLang) : null;

    if (requestedMode === 'outline' || (requestedMode === 'auto' && lang)) {
      if (!lang) throw new Error('Cannot run outline benchmark: specify a file or --lang <l>');
      const res = await outlineSource(content, lang, label);
      const metrics = measureSavings(content, res.formatted, encoding);
      if (asJson) printJson({ file: label, mode: 'outline', language: lang, metrics });
      else process.stdout.write(`${formatMetrics(metrics, `${label} (outline:${lang})`)}\n`);
      return;
    }

    const res = pack(content, { mode: requestedMode as PackMode, force: requestedMode === 'table', encoding });
    if (asJson) printJson({ file: label, mode: res.mode, lossless: res.lossless, metrics: res.metrics });
    else process.stdout.write(`${formatMetrics(res.metrics, `${label} (${res.mode})`)}\n`);
    return;
  }

  throw new Error(`Unknown command "${command}". Run "tkx help" for usage.`);
}

main().catch((err) => {
  process.stderr.write(`tkx error: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
