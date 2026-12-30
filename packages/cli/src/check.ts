import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { measureSavings, type TokenMetrics, type TokenizerEncoding } from '../../core/src/index.js';
import { detectLanguage, type SupportedLanguage } from '../../ast/src/index.js';

export interface DiagnosticItem {
  location: string;
  code?: string;
  message: string;
  count: number;
}

export interface CheckResult {
  tool: string;
  language: string;
  ok: boolean;
  available: boolean;
  totalIssues: number;
  uniqueIssues: number;
  diagnostics: DiagnosticItem[];
  formatted: string;
  metrics: TokenMetrics;
}

function resolveCommand(target: string, explicitLang?: string): { tool: string; cmd: string; args: string[]; language: string } | null {
  const abs = path.resolve(target);
  const exists = fs.existsSync(abs);
  const isFile = exists && fs.statSync(abs).isFile();

  let lang: SupportedLanguage | null = explicitLang
    ? detectLanguage(`x.${explicitLang}`, explicitLang)
    : isFile
      ? detectLanguage(target)
      : null;

  if (!lang && !isFile) {
    if (fs.existsSync(path.join(abs, 'tsconfig.json'))) lang = 'typescript';
    else if (fs.existsSync(path.join(abs, 'Cargo.toml'))) lang = 'rust';
    else if (fs.existsSync(path.join(abs, 'go.mod'))) lang = 'go';
    else if (fs.existsSync(path.join(abs, 'pyproject.toml')) || fs.existsSync(path.join(abs, 'requirements.txt'))) lang = 'python';
    else if (fs.existsSync(path.join(abs, 'composer.json'))) lang = 'php';
    else {
      const hasCsproj = exists && fs.readdirSync(abs).some((f) => f.endsWith('.csproj') || f.endsWith('.sln'));
      if (hasCsproj) lang = 'c_sharp';
    }
  }

  if (!lang) return null;

  if (lang === 'typescript' || lang === 'tsx') {
    const localTsc = path.resolve(isFile ? path.dirname(abs) : abs, 'node_modules', '.bin', 'tsc');
    const cwdTsc = path.resolve(process.cwd(), 'node_modules', '.bin', 'tsc');
    const cmd = fs.existsSync(localTsc) ? localTsc : fs.existsSync(cwdTsc) ? cwdTsc : 'tsc';
    return { tool: 'tsc', cmd, args: ['--noEmit', '--pretty', 'false'], language: lang };
  }
  if (lang === 'javascript') {
    if (isFile) return { tool: 'node', cmd: 'node', args: ['--check', target], language: lang };
    return { tool: 'tsc', cmd: 'tsc', args: ['--noEmit', '--allowJs', '--checkJs', '--pretty', 'false'], language: lang };
  }
  if (lang === 'python') {
    if (isFile) return { tool: 'py_compile', cmd: 'python3', args: ['-m', 'py_compile', target], language: lang };
    return { tool: 'ruff', cmd: 'ruff', args: ['check', '--output-format', 'concise', target], language: lang };
  }
  if (lang === 'go') {
    return { tool: 'go vet', cmd: 'go', args: ['vet', isFile ? target : './...'], language: lang };
  }
  if (lang === 'rust') {
    return { tool: 'cargo check', cmd: 'cargo', args: ['check', '--message-format', 'short'], language: lang };
  }
  if (lang === 'php') {
    if (isFile) return { tool: 'php -l', cmd: 'php', args: ['-l', target], language: lang };
    return { tool: 'phpstan', cmd: 'phpstan', args: ['analyse', '--no-progress', '--error-format=raw'], language: lang };
  }
  if (lang === 'c') {
    return { tool: 'cc', cmd: 'cc', args: ['-fsyntax-only', target], language: lang };
  }
  if (lang === 'cpp') {
    return { tool: 'c++', cmd: 'c++', args: ['-fsyntax-only', target], language: lang };
  }
  if (lang === 'java') {
    return { tool: 'javac', cmd: 'javac', args: ['-Xlint:none', target], language: lang };
  }
  if (lang === 'c_sharp') {
    return { tool: 'dotnet build', cmd: 'dotnet', args: ['build', '--nologo', '--no-restore', '-v', 'quiet'], language: lang };
  }
  return null;
}

function parseDiagnostics(raw: string): DiagnosticItem[] {
  const map = new Map<string, DiagnosticItem>();
  const tscRe = /^([^\s(]+)\((\d+),(\d+)\):\s+(?:error|warning)\s+([A-Z]+\d+):\s+(.+)$/;
  const colonRe = /^([^\s:]+):(\d+)(?::(\d+))?:\s*(?:error|warning|fatal error)?:?\s*(?:\[?([A-Za-z0-9_-]+)\]?:?\s+)?(.+)$/;

  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('No syntax errors') || line.startsWith('Found ') || line.startsWith('Finished ')) continue;

    let location = '';
    let code: string | undefined;
    let message = line;

    const tm = tscRe.exec(line);
    if (tm) {
      location = `${tm[1]}:${tm[2]}:${tm[3]}`;
      code = tm[4];
      message = tm[5].trim();
    } else {
      const cm = colonRe.exec(line);
      if (cm) {
        location = `${cm[1]}:${cm[2]}${cm[3] ? `:${cm[3]}` : ''}`;
        code = cm[4];
        message = cm[5].trim();
      }
    }

    const key = `${location}|${code ?? ''}|${message}`;
    const existing = map.get(key);
    if (existing) existing.count++;
    else map.set(key, { location, code, message, count: 1 });
  }

  return Array.from(map.values());
}

export function runCompactCheck(
  target = '.',
  options: { lang?: string; limit?: number; encoding?: TokenizerEncoding } = {}
): CheckResult {
  const resolved = resolveCommand(target, options.lang);
  const encoding = options.encoding ?? 'o200k_base';
  const limit = options.limit ?? 30;

  if (!resolved) {
    const msg = `No checker detected for "${target}". Pass --lang <ts|js|py|go|rs|php|c|cpp|java|cs>.`;
    return {
      tool: 'none',
      language: 'unknown',
      ok: false,
      available: false,
      totalIssues: 0,
      uniqueIssues: 0,
      diagnostics: [],
      formatted: msg,
      metrics: measureSavings(msg, msg, encoding),
    };
  }

  const proc = spawnSync(resolved.cmd, resolved.args, {
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
  });

  if (proc.error) {
    const msg = `Checker "${resolved.tool}" not available: ${proc.error.message}`;
    return {
      tool: resolved.tool,
      language: resolved.language,
      ok: false,
      available: false,
      totalIssues: 0,
      uniqueIssues: 0,
      diagnostics: [],
      formatted: msg,
      metrics: measureSavings(msg, msg, encoding),
    };
  }

  const raw = `${proc.stdout ?? ''}\n${proc.stderr ?? ''}`.trim();
  const ok = proc.status === 0;
  const allDiags = ok ? [] : parseDiagnostics(raw);
  const totalIssues = allDiags.reduce((acc, d) => acc + d.count, 0);
  const shown = allDiags.slice(0, limit);
  const omitted = allDiags.length - shown.length;

  let formatted: string;
  if (ok) {
    formatted = `OK (${resolved.tool})`;
  } else {
    const header = `FAIL (${resolved.tool}): ${totalIssues} issue${totalIssues === 1 ? '' : 's'}${omitted > 0 ? `, +${omitted} omitted` : ''}`;
    const lines = shown.map((d) => {
      const count = d.count > 1 ? ` x${d.count}` : '';
      const code = d.code ? ` [${d.code}]` : '';
      const loc = d.location ? `${d.location} ` : '';
      return `${loc}${code ? `${code.trim()} ` : ''}${d.message}${count}`;
    });
    formatted = [header, ...lines].join('\n');
  }

  return {
    tool: resolved.tool,
    language: resolved.language,
    ok,
    available: true,
    totalIssues,
    uniqueIssues: allDiags.length,
    diagnostics: shown,
    formatted,
    metrics: measureSavings(raw || formatted, formatted, encoding),
  };
}
