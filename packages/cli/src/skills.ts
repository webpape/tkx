import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function findSkillSource(): string {
  // Works both from packages/cli/src (tsx) and dist/packages/cli/src (compiled js).
  const candidates = [
    path.resolve(__dirname, '../../../skills/tkx/SKILL.md'),
    path.resolve(__dirname, '../../../../skills/tkx/SKILL.md'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error('Could not locate skills/tkx/SKILL.md');
}

export interface InstallSkillOptions {
  targetDir?: string;
  global?: boolean;
  claude?: boolean;
}

export function installSkill(options: InstallSkillOptions = {}): { dest: string; bytes: number } {
  const src = findSkillSource();
  let dest: string;

  if (options.global && options.claude) {
    dest = path.join(os.homedir(), '.claude', 'skills', 'tkx', 'SKILL.md');
  } else if (options.global) {
    dest = path.join(os.homedir(), '.gemini', 'config', 'skills', 'tkx', 'SKILL.md');
  } else if (options.claude) {
    dest = path.resolve(options.targetDir ?? process.cwd(), '.claude', 'skills', 'tkx', 'SKILL.md');
  } else {
    dest = path.resolve(options.targetDir ?? process.cwd(), '.agents', 'skills', 'tkx', 'SKILL.md');
  }

  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const content = fs.readFileSync(src, 'utf8');
  fs.writeFileSync(dest, content, 'utf8');
  return { dest, bytes: Buffer.byteLength(content, 'utf8') };
}

export function getSpec(topic?: string): string {
  const specs: Record<string, string> = {
    table: `TKX Table (@tkx:v1) — Lossless JSON compression
Top-level:  @tkx:v1 table(N)[k1,k2,...] followed by N CSV-like rows
Embedded:   @tkx:v1 json then JSON containing @t(N)[k1,k2,...]\\nrows\\n
Cells:      bare strings ok; quote if , " \\n ~ leading/trailing space or looks like number/bool/null/{/[
Missing:    ~ = omitted key, null = null, "" = empty string, nested obj/arr = JSON`,
    logs: `TKX Logs (@tkx:v1 logs) — Lossy deduplication
Normalizes timestamps, UUIDs, hex addrs, request IDs, long numbers, durations.
Groups identical lines with xN count; strips ANSI and vendor stack frames by default.
Flags: --limit N (top patterns), --keep-time (retain first..last HH:MM:SS).`,
    ast: `TKX AST — Top 10 languages + Vue, React, Angular (ts/tsx/js, py, java, cs, c, cpp, go, rs, php, sql, vue, .component.html)
tkx outline <file|dir|--changed>  Signatures + line ranges; respects .gitignore (--max-files N)
                                  Detects Express, Vue Router, FastAPI, Laravel, Pinia, React HOCs, Angular, Vue template uses
tkx read <file> <sym1> [sym2...]  Exact numbered lines for 1+ symbols in a single parse pass
tkx patch <file> <symbol>         Replace/insert/delete a symbol via stdin or --in <f>
                                  Flags: --mode replace|before|after|delete, --dry-run, --stats`,
    gen: `TKX Gen — One compact spec -> idiomatic code across 10+ languages
Model:   tkx gen model 'Order{id:int!,client:str!,amt:num!,status:"Paid"|"Pending"="Pending",note:str?}' --lang py
         Types: int, long, num, str, bool, date, datetime, uuid, json, T[], "A"|"B", ModelRef
         Targets: ts (--variant zod), js, py (--variant dataclass), java, cs, go, rs, php, sql, c, cpp
Test:    tkx gen test --lang go <<'EOF'
         add(a:int, b:int)->int
         1, 2 => 3
         neg | -5, 5 => 0
         EOF
API:     tkx gen api 'Order /api/orders CRUD auth' --lang py
         Targets: ts, js, py, go, java, cs, rs, php
Flags:   --out <file>, --stats, --json`,
    check: `TKX Check — Compact 1-line-per-error bridge over native compilers/linters
Auto-detects: tsc, node --check, ruff/py_compile, go vet, cargo check, php -l, cc, c++, javac, dotnet build
Usage: tkx check [file|dir] [--lang <l>] [--limit 30] [--stats] [--json]`,
  };

  if (topic && specs[topic.toLowerCase()]) {
    return specs[topic.toLowerCase()];
  }

  return `tkx — Minimal-token CLI (BPE measured with o200k_base)
Commands:
  tkx pack [file] [--mode auto|json|table|logs|text] [--stats] [--json]
  tkx unpack [file] [--minify]
  tkx outline <file|dir|--changed> [--lang <l>] [--max-files N] [--no-cache] [--stats] [--json]
  tkx cache [stats|clear]
  tkx read <file> <sym1> [sym2...] [--lang <l>] [--json]
  tkx patch <file> <symbol> [--mode replace|before|after|delete] [--in <f>] [--dry-run] [--stats]
  tkx gen model|test|api [spec|file] --lang <l> [--variant <v>] [--out <file>] [--stats] [--json]
  tkx check [file|dir] [--lang <l>] [--limit N] [--stats] [--json]
  tkx bench <file> [--mode auto|json|table|logs|outline] [--json]
  tkx spec [table|logs|ast|gen|check]
  tkx skills install [dir] [--global] [--claude]
Use stdin when [file] is omitted or "-".`;
}
