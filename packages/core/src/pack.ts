import { packJson, unpackJson, isTkxJson, type PackJsonOptions } from './table.js';
import { packLogs, type PackLogsOptions } from './logs.js';
import { measureSavings, type TokenMetrics, type TokenizerEncoding } from './tokenizer.js';

export type PackMode = 'auto' | 'json' | 'table' | 'logs' | 'text';

export interface PackOptions extends PackJsonOptions, PackLogsOptions {
  mode?: PackMode;
  encoding?: TokenizerEncoding;
}

export interface PackResult {
  mode: Exclude<PackMode, 'auto'>;
  output: string;
  lossless: boolean;
  metrics: TokenMetrics;
}

function looksLikeLogs(input: string): boolean {
  const lines = input.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 4) return false;

  const logSignalRe =
    /(?:\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}|\b\d{2}:\d{2}:\d{2}\b|\b(?:INFO|WARN|WARNING|ERROR|ERR|DEBUG|TRACE|FATAL|CRITICAL)\b|^\s*at\s+\S+)/;
  let hits = 0;
  const sample = Math.min(lines.length, 40);
  for (let i = 0; i < sample; i++) {
    if (logSignalRe.test(lines[i])) hits++;
  }
  return hits / sample >= 0.3;
}

export function detectMode(input: string): Exclude<PackMode, 'auto'> {
  const trimmed = input.trim();
  if (!trimmed) return 'text';
  if (trimmed[0] === '{' || trimmed[0] === '[') {
    try {
      JSON.parse(trimmed);
      return 'json';
    } catch {
      // Not valid JSON; fall through
    }
  }
  if (looksLikeLogs(trimmed)) return 'logs';
  return 'text';
}

function packText(input: string): string {
  // Light lossless-ish whitespace cleanup for plain text.
  return input
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function pack(input: string, options: PackOptions = {}): PackResult {
  const requested = options.mode ?? 'auto';
  const mode = requested === 'auto' ? detectMode(input) : requested;
  const encoding = options.encoding ?? 'o200k_base';

  let output: string;
  let lossless = true;

  if (mode === 'json' || mode === 'table') {
    output = packJson(input, { force: options.force || mode === 'table' });
    lossless = true;
  } else if (mode === 'logs') {
    output = packLogs(input, options);
    lossless = false;
  } else {
    output = packText(input);
    lossless = true;
  }

  return {
    mode,
    output,
    lossless,
    metrics: measureSavings(input, output, encoding),
  };
}

export function unpack(input: string, pretty = true): string {
  if (isTkxJson(input)) {
    const data = unpackJson(input);
    return pretty ? JSON.stringify(data, null, 2) : JSON.stringify(data);
  }
  const trimmed = input.trim();
  if (trimmed.startsWith('@tkx:v1 logs')) {
    throw new Error('Cannot unpack @tkx:v1 logs: log deduplication is intentionally lossy.');
  }
  // Pass-through for standard JSON
  if (trimmed[0] === '{' || trimmed[0] === '[') {
    const data = JSON.parse(trimmed);
    return pretty ? JSON.stringify(data, null, 2) : JSON.stringify(data);
  }
  return input;
}
