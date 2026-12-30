#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dir = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dir, '..');
const OUT = path.join(ROOT, 'dist-npm');

const rootPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

function copyRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyRecursive(s, d);
    else fs.copyFileSync(s, d);
  }
}

// 1. Clean staging directory & rebuild TypeScript output
fs.rmSync(OUT, { recursive: true, force: true });
execSync('tsc -p tsconfig.build.json', { cwd: ROOT, stdio: 'inherit' });

const cliEntry = path.join(ROOT, 'dist/packages/cli/src/index.js');
fs.chmodSync(cliEntry, 0o755);

// 2. Copy compiled JS, skill files, and docs
copyRecursive(path.join(ROOT, 'dist'), path.join(OUT, 'dist'));
copyRecursive(path.join(ROOT, 'skills'), path.join(OUT, 'skills'));

for (const file of ['README.md', 'LICENSE', 'llms.txt']) {
  const src = path.join(ROOT, file);
  if (fs.existsSync(src)) fs.copyFileSync(src, path.join(OUT, file));
}

// Also ensure executable bit in staged copy
fs.chmodSync(path.join(OUT, 'dist/packages/cli/src/index.js'), 0o755);

// 3. Emit clean publishable package.json for @webpape/tkx
const npmPkg = {
  name: '@webpape/tkx',
  version: rootPkg.version,
  description:
    'Universal CLI & Agent Skill that cuts LLM coding tokens by 60-96%. Cached AST outlines, surgical symbol edits, JSON/log packing, and cross-language codegen.',
  license: rootPkg.license || 'MIT',
  homepage: rootPkg.homepage,
  repository: {
    type: 'git',
    url: 'git+https://github.com/webpape/tkx.git',
  },
  bugs: rootPkg.bugs,
  keywords: [
    'tkx',
    'llm',
    'tokens',
    'cli',
    'agent-skill',
    'tree-sitter',
    'wasm',
    'ai-coding',
    'codegen',
    'typescript',
    'ast',
  ],
  type: 'module',
  bin: {
    tkx: './dist/packages/cli/src/index.js',
  },
  files: ['dist', 'skills', 'README.md', 'LICENSE', 'llms.txt'],
  engines: {
    node: '>=18.0.0',
  },
  dependencies: rootPkg.dependencies,
  publishConfig: {
    access: 'public',
  },
};

fs.writeFileSync(path.join(OUT, 'package.json'), `${JSON.stringify(npmPkg, null, 2)}\n`, 'utf8');

console.log(`\n✓ Built @webpape/tkx v${npmPkg.version} in dist-npm/`);
console.log('  Test locally : cd dist-npm && npm pack --dry-run');
console.log('  Publish      : cd dist-npm && npm publish --access public');
