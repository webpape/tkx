export {
  EXT_TO_LANG,
  LANG_ALIAS,
  SHORT_LANG,
  detectLanguage,
  getWasmFileName,
  type SupportedLanguage,
} from './languages.js';

export { getLanguage, parseSource } from './parser.js';

export {
  outlineSource,
  flattenSymbols,
  type SymbolEntry,
  type OutlineResult,
} from './outline.js';

export { readSymbol, readSymbols, type ReadSymbolResult } from './read.js';

export { patchSymbol, type PatchAction, type PatchResult } from './patch.js';
