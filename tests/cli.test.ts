import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const TSX_BIN = path.join(ROOT, 'node_modules', '.bin', 'tsx');
const CLI_ENTRY = path.join(ROOT, 'packages', 'cli', 'src', 'index.ts');

function runCli(args: string[], input?: string): string {
  return execFileSync(TSX_BIN, [CLI_ENTRY, ...args], {
    cwd: ROOT,
    input,
    encoding: 'utf8',
  });
}

describe('tkx CLI end-to-end', () => {
  it('prints spec and installs SKILL.md into a target directory', () => {
    const spec = runCli(['spec', 'table']);
    expect(spec).toContain('@tkx:v1 table');

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tkx-skill-test-'));
    try {
      const out = runCli(['skills', 'install', tmpDir]);
      expect(out).toContain('SKILL.md');
      const installed = path.join(tmpDir, '.agents', 'skills', 'tkx', 'SKILL.md');
      expect(fs.existsSync(installed)).toBe(true);
      expect(fs.readFileSync(installed, 'utf8')).toContain('name: tkx');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('packs and unpacks JSON over stdin/stdout losslessly', () => {
    const data = Array.from({ length: 10 }, (_, i) => ({
      id: i + 1,
      name: `Item ${i + 1}`,
      active: i % 2 === 0,
    }));
    const packed = runCli(['pack', '--mode', 'table'], JSON.stringify(data, null, 2));
    expect(packed.startsWith('@tkx:v1 table(10)[')).toBe(true);

    const unpacked = runCli(['unpack'], packed);
    expect(JSON.parse(unpacked)).toEqual(data);
  });

  it('outlines and reads a real TypeScript file from the repo', () => {
    const outline = runCli(['outline', 'packages/core/src/tokenizer.ts']);
    expect(outline).toContain('measureSavings');
    expect(outline).toContain('countTokens');

    const fn = runCli(['read', 'packages/core/src/tokenizer.ts', 'measureSavings']);
    expect(fn).toContain('export function measureSavings');
  });

  it('benchmarks a file in --json mode with real o200k_base metrics', () => {
    const raw = runCli(['bench', 'packages/core/src/table.ts', '--json']);
    const parsed = JSON.parse(raw);
    expect(parsed.mode).toBe('outline');
    expect(parsed.metrics.encoding).toBe('o200k_base');
    expect(parsed.metrics.savingsPct).toBeGreaterThan(60);
  });
});
