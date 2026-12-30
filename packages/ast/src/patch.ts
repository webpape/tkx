import { readSymbol } from './read.js';
import type { SymbolEntry } from './outline.js';
import type { SupportedLanguage } from './languages.js';

export type PatchAction = 'replace' | 'before' | 'after' | 'delete';

export interface PatchResult {
  found: boolean;
  ambiguous?: boolean;
  symbol?: SymbolEntry;
  candidates?: SymbolEntry[];
  action: PatchAction;
  output: string;
  changed: boolean;
  removedLines: number;
  addedLines: number;
  message: string;
}

function splitLinesPreserveEnding(source: string): { lines: string[]; eol: string; hasTrailingNewline: boolean } {
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  const hasTrailingNewline = source.endsWith('\n') || source.endsWith('\r');
  const trimmed = hasTrailingNewline ? source.slice(0, source.endsWith('\r\n') ? -2 : -1) : source;
  const lines = trimmed.length === 0 ? [] : trimmed.split(/\r?\n/);
  return { lines, eol, hasTrailingNewline };
}

/**
 * Applies a symbol-addressed edit (`replace`, `before`, `after`, `delete`) using AST line ranges.
 * The caller never needs to repeat surrounding file context.
 */
export async function patchSymbol(
  source: string,
  query: string,
  lang: SupportedLanguage,
  options: {
    action: PatchAction;
    content?: string;
    file?: string;
  }
): Promise<PatchResult> {
  const file = options.file ?? '<stdin>';
  const read = await readSymbol(source, query, lang, file);

  if (!read.found || !read.symbol) {
    return {
      found: false,
      ambiguous: read.ambiguous,
      candidates: read.candidates,
      action: options.action,
      output: source,
      changed: false,
      removedLines: 0,
      addedLines: 0,
      message: read.formatted,
    };
  }

  const sym = read.symbol;
  const { lines, eol, hasTrailingNewline } = splitLinesPreserveEnding(source);
  const startIdx = sym.startLine - 1;
  const endIdx = sym.endLine; // exclusive

  const rawContent = options.content ?? '';
  const strippedContent = rawContent.replace(/\r?\n$/, '');
  const insertLines = strippedContent.length === 0 && options.action === 'delete'
    ? []
    : strippedContent.split(/\r?\n/);

  let nextLines: string[];
  let removedLines = 0;
  let addedLines = 0;

  if (options.action === 'replace') {
    nextLines = [...lines.slice(0, startIdx), ...insertLines, ...lines.slice(endIdx)];
    removedLines = endIdx - startIdx;
    addedLines = insertLines.length;
  } else if (options.action === 'before') {
    nextLines = [...lines.slice(0, startIdx), ...insertLines, ...lines.slice(startIdx)];
    addedLines = insertLines.length;
  } else if (options.action === 'after') {
    nextLines = [...lines.slice(0, endIdx), ...insertLines, ...lines.slice(endIdx)];
    addedLines = insertLines.length;
  } else {
    nextLines = [...lines.slice(0, startIdx), ...lines.slice(endIdx)];
    removedLines = endIdx - startIdx;
  }

  const output = nextLines.join(eol) + (hasTrailingNewline && nextLines.length > 0 ? eol : '');
  const changed = output !== source;
  const range = sym.startLine === sym.endLine ? `L${sym.startLine}` : `L${sym.startLine}-L${sym.endLine}`;

  return {
    found: true,
    symbol: sym,
    action: options.action,
    output,
    changed,
    removedLines,
    addedLines,
    message: `${options.action} ${sym.qualifiedName} (${range}): -${removedLines} +${addedLines} lines`,
  };
}
