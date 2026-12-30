export type SupportedLanguage =
  | 'typescript'
  | 'tsx'
  | 'javascript'
  | 'python'
  | 'java'
  | 'c_sharp'
  | 'c'
  | 'cpp'
  | 'go'
  | 'rust'
  | 'php'
  | 'sql'
  | 'vue'
  | 'angular_html';

export const EXT_TO_LANG: Record<string, SupportedLanguage> = {
  '.ts': 'typescript',
  '.mts': 'typescript',
  '.cts': 'typescript',
  '.tsx': 'tsx',
  '.js': 'javascript',
  '.jsx': 'javascript',
  '.mjs': 'javascript',
  '.cjs': 'javascript',
  '.py': 'python',
  '.pyi': 'python',
  '.java': 'java',
  '.cs': 'c_sharp',
  '.c': 'c',
  '.h': 'c',
  '.cpp': 'cpp',
  '.cc': 'cpp',
  '.cxx': 'cpp',
  '.hpp': 'cpp',
  '.hh': 'cpp',
  '.hxx': 'cpp',
  '.go': 'go',
  '.rs': 'rust',
  '.php': 'php',
  '.sql': 'sql',
  '.vue': 'vue',
};

export const LANG_ALIAS: Record<string, SupportedLanguage> = {
  ts: 'typescript',
  typescript: 'typescript',
  tsx: 'tsx',
  js: 'javascript',
  jsx: 'javascript',
  javascript: 'javascript',
  py: 'python',
  python: 'python',
  java: 'java',
  cs: 'c_sharp',
  csharp: 'c_sharp',
  c_sharp: 'c_sharp',
  'c#': 'c_sharp',
  c: 'c',
  cpp: 'cpp',
  'c++': 'cpp',
  go: 'go',
  golang: 'go',
  rs: 'rust',
  rust: 'rust',
  php: 'php',
  sql: 'sql',
  vue: 'vue',
  angular_html: 'angular_html',
  nghtml: 'angular_html',
};

export const SHORT_LANG: Record<SupportedLanguage, string> = {
  typescript: 'ts',
  tsx: 'tsx',
  javascript: 'js',
  python: 'py',
  java: 'java',
  c_sharp: 'cs',
  c: 'c',
  cpp: 'cpp',
  go: 'go',
  rust: 'rs',
  php: 'php',
  sql: 'sql',
  vue: 'vue',
  angular_html: 'ng-html',
};

export function detectLanguage(filePath: string, explicit?: string): SupportedLanguage | null {
  if (explicit) {
    return LANG_ALIAS[explicit.toLowerCase()] ?? null;
  }
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.component.html')) return 'angular_html';
  const dot = filePath.lastIndexOf('.');
  if (dot === -1) return null;
  const ext = filePath.slice(dot).toLowerCase();
  return EXT_TO_LANG[ext] ?? null;
}

export function getWasmFileName(lang: SupportedLanguage): string | null {
  if (lang === 'sql' || lang === 'vue' || lang === 'angular_html') return null;
  return `tree-sitter-${lang}.wasm`;
}
