import { countTokens as countO200k } from 'gpt-tokenizer/encoding/o200k_base';
import { countTokens as countCl100k } from 'gpt-tokenizer/encoding/cl100k_base';

export type TokenizerEncoding = 'o200k_base' | 'cl100k_base';

export interface TokenMetrics {
  encoding: TokenizerEncoding;
  beforeTokens: number;
  afterTokens: number;
  savedTokens: number;
  savingsPct: number;
  beforeChars: number;
  afterChars: number;
  beforeLines: number;
  afterLines: number;
}

export function countTokens(text: string, encoding: TokenizerEncoding = 'o200k_base'): number {
  if (!text) return 0;
  return encoding === 'cl100k_base' ? countCl100k(text) : countO200k(text);
}

export function countLines(text: string): number {
  if (!text) return 0;
  return text.split(/\r?\n/).length;
}

export function measureSavings(
  before: string,
  after: string,
  encoding: TokenizerEncoding = 'o200k_base'
): TokenMetrics {
  const beforeTokens = countTokens(before, encoding);
  const afterTokens = countTokens(after, encoding);
  const savedTokens = beforeTokens - afterTokens;
  const savingsPct =
    beforeTokens > 0 ? Math.round((savedTokens / beforeTokens) * 1000) / 10 : 0;

  return {
    encoding,
    beforeTokens,
    afterTokens,
    savedTokens,
    savingsPct,
    beforeChars: before.length,
    afterChars: after.length,
    beforeLines: countLines(before),
    afterLines: countLines(after),
  };
}

export function formatMetrics(metrics: TokenMetrics, label?: string): string {
  const prefix = label ? `[${label}] ` : '';
  const sign = metrics.savedTokens >= 0 ? '-' : '+';
  const absPct = Math.abs(metrics.savingsPct).toFixed(1);
  return `${prefix}${metrics.beforeTokens} → ${metrics.afterTokens} tokens (${sign}${absPct}%, ${metrics.beforeLines}→${metrics.afterLines}L, ${metrics.encoding})`;
}
