import { flattenSymbols, outlineSource, type SymbolEntry } from './outline.js';
import type { SupportedLanguage } from './languages.js';

export interface ReadSymbolResult {
  found: boolean;
  ambiguous?: boolean;
  symbol?: SymbolEntry;
  candidates?: SymbolEntry[];
  formatted: string;
}

export async function readSymbol(
  source: string,
  query: string,
  lang: SupportedLanguage,
  file = '<stdin>'
): Promise<ReadSymbolResult> {
  const outline = await outlineSource(source, lang, file);
  const all = flattenSymbols(outline.symbols);
  const q = query.trim();
  const qLower = q.toLowerCase();

  const exactQual = all.filter((s) => s.qualifiedName === q);
  const exactName = all.filter((s) => s.name === q);
  const ciQual = all.filter((s) => s.qualifiedName.toLowerCase() === qLower);
  const ciName = all.filter((s) => s.name.toLowerCase() === qLower);
  const suffix = all.filter((s) => s.qualifiedName.toLowerCase().endsWith(`.${qLower}`));

  const matches =
    exactQual.length > 0
      ? exactQual
      : exactName.length > 0
        ? exactName
        : ciQual.length > 0
          ? ciQual
          : ciName.length > 0
            ? ciName
            : suffix;

  if (matches.length === 0) {
    const avail = all
      .slice(0, 12)
      .map((s) => `${s.qualifiedName} (L${s.startLine}-L${s.endLine})`)
      .join(', ');
    return {
      found: false,
      formatted: `Symbol "${q}" not found in ${file}.${avail ? ` Available: ${avail}` : ''}`,
    };
  }

  if (matches.length > 1) {
    const list = matches
      .map((s) => `  - ${s.qualifiedName} (${s.signature}) L${s.startLine}-L${s.endLine}`)
      .join('\n');
    return {
      found: false,
      ambiguous: true,
      candidates: matches,
      formatted: `Ambiguous symbol "${q}" in ${file}:\n${list}`,
    };
  }

  const sym = matches[0];
  const lines = source.split(/\r?\n/);
  const bodyLines: string[] = [];
  for (let ln = sym.startLine; ln <= sym.endLine && ln <= lines.length; ln++) {
    bodyLines.push(`${ln}| ${lines[ln - 1]}`);
  }

  return {
    found: true,
    symbol: sym,
    formatted: `# ${file} :: ${sym.qualifiedName} (L${sym.startLine}-L${sym.endLine})\n${bodyLines.join('\n')}`,
  };
}

/**
 * Reads multiple symbols from one file in a single AST parse pass.
 */
export async function readSymbols(
  source: string,
  queries: string[],
  lang: SupportedLanguage,
  file = '<stdin>'
): Promise<{ allFound: boolean; results: ReadSymbolResult[]; formatted: string }> {
  const outline = await outlineSource(source, lang, file);
  const all = flattenSymbols(outline.symbols);
  const lines = source.split(/\r?\n/);

  const results: ReadSymbolResult[] = queries.map((query) => {
    const q = query.trim();
    const qLower = q.toLowerCase();
    const exactQual = all.filter((s) => s.qualifiedName === q);
    const exactName = all.filter((s) => s.name === q);
    const ciQual = all.filter((s) => s.qualifiedName.toLowerCase() === qLower);
    const ciName = all.filter((s) => s.name.toLowerCase() === qLower);
    const suffix = all.filter((s) => s.qualifiedName.toLowerCase().endsWith(`.${qLower}`));
    const matches =
      exactQual.length > 0
        ? exactQual
        : exactName.length > 0
          ? exactName
          : ciQual.length > 0
            ? ciQual
            : ciName.length > 0
              ? ciName
              : suffix;

    if (matches.length === 0) {
      return { found: false, formatted: `Symbol "${q}" not found in ${file}.` };
    }
    if (matches.length > 1) {
      const list = matches
        .map((s) => `  - ${s.qualifiedName} (${s.signature}) L${s.startLine}-L${s.endLine}`)
        .join('\n');
      return {
        found: false,
        ambiguous: true,
        candidates: matches,
        formatted: `Ambiguous symbol "${q}" in ${file}:\n${list}`,
      };
    }
    const sym = matches[0];
    const bodyLines: string[] = [];
    for (let ln = sym.startLine; ln <= sym.endLine && ln <= lines.length; ln++) {
      bodyLines.push(`${ln}| ${lines[ln - 1]}`);
    }
    return {
      found: true,
      symbol: sym,
      formatted: `# ${file} :: ${sym.qualifiedName} (L${sym.startLine}-L${sym.endLine})\n${bodyLines.join('\n')}`,
    };
  });

  return {
    allFound: results.every((r) => r.found),
    results,
    formatted: results.map((r) => r.formatted).join('\n\n'),
  };
}
