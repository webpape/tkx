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

      runCli(['skills', 'install', tmpDir, '--claude']);
      const claudeInstalled = path.join(tmpDir, '.claude', 'skills', 'tkx', 'SKILL.md');
      expect(fs.existsSync(claudeInstalled)).toBe(true);
      expect(fs.readFileSync(claudeInstalled, 'utf8')).toContain('name: tkx');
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

    const multi = runCli(['read', 'packages/core/src/tokenizer.ts', 'countTokens', 'countLines']);
    expect(multi).toContain('export function countTokens');
    expect(multi).toContain('export function countLines');

    const changed = runCli(['outline', '--changed']);
    expect(changed.length).toBeGreaterThan(0);

    // Persistent outline cache hit check (using isolated XDG_CACHE_HOME)
    const tmpCache = fs.mkdtempSync(path.join(os.tmpdir(), 'tkx-cache-test-'));
    try {
      const env = { ...process.env, XDG_CACHE_HOME: tmpCache };
      const first = JSON.parse(
        execFileSync(TSX_BIN, [CLI_ENTRY, 'outline', 'packages/core/src/tokenizer.ts', '--json'], {
          cwd: ROOT,
          env,
          encoding: 'utf8',
        })
      );
      expect(first.cachedHits).toBe(0);

      const second = JSON.parse(
        execFileSync(TSX_BIN, [CLI_ENTRY, 'outline', 'packages/core/src/tokenizer.ts', '--json'], {
          cwd: ROOT,
          env,
          encoding: 'utf8',
        })
      );
      expect(second.cachedHits).toBe(1);
      expect(second.output).toBe(first.output);

      const stats = JSON.parse(
        execFileSync(TSX_BIN, [CLI_ENTRY, 'cache', 'stats', '--json'], { cwd: ROOT, env, encoding: 'utf8' })
      );
      expect(stats.entries).toBe(1);

      execFileSync(TSX_BIN, [CLI_ENTRY, 'cache', 'clear'], { cwd: ROOT, env, encoding: 'utf8' });
      const afterClear = JSON.parse(
        execFileSync(TSX_BIN, [CLI_ENTRY, 'cache', 'stats', '--json'], { cwd: ROOT, env, encoding: 'utf8' })
      );
      expect(afterClear.entries).toBe(0);
    } finally {
      fs.rmSync(tmpCache, { recursive: true, force: true });
    }
  });

  it('benchmarks a file in --json mode with real o200k_base metrics', () => {
    const raw = runCli(['bench', 'packages/core/src/table.ts', '--json']);
    const parsed = JSON.parse(raw);
    expect(parsed.mode).toBe('outline');
    expect(parsed.metrics.encoding).toBe('o200k_base');
    expect(parsed.metrics.savingsPct).toBeGreaterThan(60);
  });

  it('runs gen model and patch via CLI end-to-end', () => {
    const spec = 'User{id:int!,email:str!,role:"admin"|"user"="user"}';
    const raw = runCli(['gen', 'model', spec, '--lang', 'go', '--json']);
    const parsed = JSON.parse(raw);
    expect(parsed.target).toBe('go');
    expect(parsed.code).toContain('type User struct');
    expect(parsed.metrics.savingsPct).toBeGreaterThan(50);

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tkx-patch-test-'));
    try {
      const target = path.join(tmpDir, 'math.ts');
      fs.writeFileSync(target, 'export function a() {\n  return 1;\n}\nexport function b() {\n  return 2;\n}\n', 'utf8');
      runCli(['patch', target, 'b', '--mode', 'replace'], 'export function b() {\n  return 99;\n}');
      const updated = fs.readFileSync(target, 'utf8');
      expect(updated).toContain('return 1;');
      expect(updated).toContain('return 99;');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('runs gen test, gen api, and compact check via CLI', () => {
    const testSpec = 'add(a:int, b:int)->int\n1, 2 => 3\n-1, 1 => 0\n';
    const testOut = runCli(['gen', 'test', '--lang', 'py', '--json'], testSpec);
    const parsedTest = JSON.parse(testOut);
    expect(parsedTest.kind).toBe('test');
    expect(parsedTest.code).toContain('@pytest.mark.parametrize');

    const apiOut = runCli(['gen', 'api', 'Order /api/orders CRUD auth', '--lang', 'ts', '--json']);
    const parsedApi = JSON.parse(apiOut);
    expect(parsedApi.kind).toBe('api');
    expect(parsedApi.code).toContain("router.get('/api/orders'");

    const checkOut = runCli(['check', '.', '--json']);
    const parsedCheck = JSON.parse(checkOut);
    expect(parsedCheck.ok).toBe(true);
    expect(parsedCheck.tool).toBe('tsc');
  });
});
