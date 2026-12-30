import fs from 'node:fs';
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

export function installSkill(targetDir = process.cwd()): { dest: string; bytes: number } {
  const src = findSkillSource();
  const dest = path.resolve(targetDir, '.agents', 'skills', 'tkx', 'SKILL.md');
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
    ast: `TKX AST — Top 10 languages (ts/tsx/js, py, java, cs, c, cpp, go, rs, php, sql)
tkx outline <file|dir>       Signatures + line ranges (L12-L48), no function bodies
tkx read <file> <symbol>     Exact numbered lines for one symbol (e.g. OrderService.create)
tkx patch <file> <symbol>    Replace/insert/delete a symbol via stdin or --in <f>
                             Flags: --mode replace|before|after|delete, --dry-run, --stats`,
    gen: `TKX Gen — One compact model spec -> 11 languages
Syntax:  Order{id:int!,client:str!,amt:num!,status:"Paid"|"Pending"="Pending",note:str?,tags:str[]}
Types:   int, long, num, str, bool, date, datetime, uuid, json, T[], "A"|"B", OtherModel
Flags:   --lang ts|js|py|java|cs|go|rs|php|sql|c|cpp  [--variant zod|dataclass] [--out <file>] [--stats]
Example: echo 'User{id:int!,email:str!,role:"admin"|"user"="user"}' | tkx gen model --lang py`,
  };

  if (topic && specs[topic.toLowerCase()]) {
    return specs[topic.toLowerCase()];
  }

  return `tkx — Minimal-token CLI (BPE measured with o200k_base)
Commands:
  tkx pack [file] [--mode auto|json|table|logs|text] [--stats] [--json]
  tkx unpack [file] [--minify]
  tkx outline <file|dir> [--lang <l>] [--stats] [--json]
  tkx read <file> <symbol> [--lang <l>] [--json]
  tkx patch <file> <symbol> [--mode replace|before|after|delete] [--in <f>] [--dry-run] [--stats]
  tkx gen model [spec|file] --lang <l> [--variant <v>] [--out <file>] [--stats] [--json]
  tkx bench <file> [--mode auto|json|table|logs|outline] [--json]
  tkx spec [table|logs|ast|gen]
  tkx skills install [dir]
Use stdin when [file] is omitted or "-".`;
}
