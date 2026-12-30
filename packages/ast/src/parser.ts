import Parser from 'web-tree-sitter';
import path from 'node:path';
import { createRequire } from 'node:module';
import { getWasmFileName, type SupportedLanguage } from './languages.js';

const require = createRequire(import.meta.url);

let initialized = false;
let initPromise: Promise<void> | null = null;
const langCache = new Map<SupportedLanguage, Parser.Language>();

function resolveWasmDir(): string {
  const pkgJson = require.resolve('tree-sitter-wasms/package.json');
  return path.join(path.dirname(pkgJson), 'out');
}

async function ensureInit(): Promise<void> {
  if (initialized) return;
  if (!initPromise) {
    initPromise = Parser.init().then(() => {
      initialized = true;
    });
  }
  await initPromise;
}

export async function getLanguage(lang: SupportedLanguage): Promise<Parser.Language> {
  const cached = langCache.get(lang);
  if (cached) return cached;

  const wasmFile = getWasmFileName(lang);
  if (!wasmFile) {
    throw new Error(`No tree-sitter WASM grammar for language: ${lang}`);
  }

  await ensureInit();
  const wasmPath = path.join(resolveWasmDir(), wasmFile);
  const loaded = await Parser.Language.load(wasmPath);
  langCache.set(lang, loaded);
  return loaded;
}

export async function parseSource(
  source: string,
  lang: SupportedLanguage
): Promise<Parser.Tree> {
  const language = await getLanguage(lang);
  const parser = new Parser();
  parser.setLanguage(language);
  const tree = parser.parse(source);
  parser.delete();
  return tree;
}
