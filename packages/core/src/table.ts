import { countTokens } from './tokenizer.js';

export const TKX_TABLE_HEADER = '@tkx:v1 table';
export const TKX_JSON_HEADER = '@tkx:v1 json';

const RESERVED_BARE = new Set(['true', 'false', 'null', '~']);
const NUMBER_LIKE = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
const LEADING_ZERO_INT = /^-?0\d+$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function getPackableKeys(arr: unknown[]): string[] | null {
  if (arr.length < 2) return null;
  const keySet = new Set<string>();
  let totalEntries = 0;

  for (const item of arr) {
    if (!isPlainObject(item)) return null;
    const keys = Object.keys(item);
    totalEntries += keys.length;
    for (const k of keys) keySet.add(k);
  }

  const allKeys = Array.from(keySet);
  if (allKeys.length === 0 || allKeys.length > 64) return null;

  // Allow sparse objects as long as at least 60% of cells are populated.
  const density = totalEntries / (arr.length * allKeys.length);
  if (density < 0.6) return null;

  return allKeys;
}

function encodeHeaderKey(key: string): string {
  if (/^[A-Za-z_][A-Za-z0-9_.$:/-]*$/.test(key)) return key;
  return JSON.stringify(key);
}

function encodeCell(value: unknown, present: boolean): string {
  if (!present) return '~';
  if (value === null) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'null';
  if (typeof value === 'string') {
    if (
      value.length === 0 ||
      RESERVED_BARE.has(value) ||
      NUMBER_LIKE.test(value) ||
      LEADING_ZERO_INT.test(value) ||
      value[0] === '{' ||
      value[0] === '[' ||
      value.trim() !== value ||
      /[,"\r\n]/.test(value)
    ) {
      return JSON.stringify(value);
    }
    return value;
  }
  return JSON.stringify(value);
}

function formatTableBlock(
  rows: Record<string, unknown>[],
  keys: string[],
  prefix: string
): string {
  const header = `${prefix}(${rows.length})[${keys.map(encodeHeaderKey).join(',')}]`;
  const lines = [header];
  for (const row of rows) {
    const cells = keys.map((k) => encodeCell(row[k], Object.prototype.hasOwnProperty.call(row, k)));
    lines.push(cells.join(','));
  }
  return lines.join('\n');
}

function encodeJsonValue(value: unknown, depth = 0): string {
  if (Array.isArray(value)) {
    const keys = getPackableKeys(value);
    if (keys) {
      return `${formatTableBlock(value as Record<string, unknown>[], keys, '@t')}\n`;
    }
    if (value.length === 0) return '[]';
    return `[${value.map((v) => encodeJsonValue(v, depth + 1)).join(',')}]`;
  }
  if (isPlainObject(value)) {
    const entries = Object.entries(value);
    if (entries.length === 0) return '{}';
    const parts = entries.map(([k, v]) => `${JSON.stringify(k)}:${encodeJsonValue(v, depth + 1)}`);
    return `{${parts.join(',')}}`;
  }
  return JSON.stringify(value);
}

export interface PackJsonOptions {
  /** Force TKX tabular output even if minified JSON uses fewer tokens. */
  force?: boolean;
}

/**
 * Losslessly packs JSON into TKX tabular format (`@tkx:v1 table` / `@tkx:v1 json`).
 * Falls back to minified JSON when packing does not save tokens (unless `force: true`).
 */
export function packJson(input: string | unknown, options: PackJsonOptions = {}): string {
  const data = typeof input === 'string' ? JSON.parse(input) : input;
  const minified = JSON.stringify(data);

  let candidate: string | null = null;
  if (Array.isArray(data)) {
    const keys = getPackableKeys(data);
    if (keys) {
      candidate = formatTableBlock(data as Record<string, unknown>[], keys, TKX_TABLE_HEADER);
    }
  }

  if (!candidate) {
    const embedded = encodeJsonValue(data);
    if (embedded.includes('@t(')) {
      candidate = `${TKX_JSON_HEADER}\n${embedded}`;
    }
  }

  if (!candidate) return minified;
  if (options.force) return candidate;

  // Guard against BPE regressions: only adopt candidate when strictly smaller.
  return countTokens(candidate) < countTokens(minified) ? candidate : minified;
}

function parseHeaderKeys(src: string, startIndex: number): { keys: string[]; nextIndex: number } {
  if (src[startIndex] !== '[') {
    throw new Error(`Expected '[' at offset ${startIndex} in TKX table header`);
  }
  const keys: string[] = [];
  let i = startIndex + 1;

  while (i < src.length) {
    if (src[i] === ']') {
      return { keys, nextIndex: i + 1 };
    }
    if (src[i] === '"') {
      const end = scanJsonStringEnd(src, i);
      keys.push(JSON.parse(src.slice(i, end)) as string);
      i = end;
    } else {
      const start = i;
      while (i < src.length && src[i] !== ',' && src[i] !== ']') i++;
      const key = src.slice(start, i);
      if (!key) throw new Error(`Empty header key at offset ${start}`);
      keys.push(key);
    }
    if (src[i] === ',') {
      i++;
    } else if (src[i] !== ']') {
      throw new Error(`Expected ',' or ']' at offset ${i} in TKX table header`);
    }
  }
  throw new Error('Unterminated TKX table header');
}

function scanJsonStringEnd(src: string, start: number): number {
  let i = start + 1;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (ch === '"') return i + 1;
    i++;
  }
  throw new Error(`Unterminated quoted string at offset ${start}`);
}

function scanBalancedJsonEnd(src: string, start: number): number {
  const open = src[start];
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  let i = start;

  while (i < src.length) {
    const ch = src[i];
    if (ch === '"') {
      i = scanJsonStringEnd(src, i);
      continue;
    }
    if (ch === open) depth++;
    else if (ch === close) {
      depth--;
      if (depth === 0) return i + 1;
    }
    i++;
  }
  throw new Error(`Unterminated JSON cell starting with '${open}' at offset ${start}`);
}

interface ParsedCell {
  present: boolean;
  value: unknown;
}

function parseRow(
  src: string,
  start: number,
  expectedCols: number
): { cells: ParsedCell[]; nextIndex: number } {
  const cells: ParsedCell[] = [];
  let i = start;

  while (cells.length < expectedCols) {
    if (i > src.length) {
      throw new Error(`Unexpected end of row: expected ${expectedCols} columns, got ${cells.length}`);
    }
    const ch = src[i];
    let cell: ParsedCell;

    if (ch === '"') {
      const end = scanJsonStringEnd(src, i);
      cell = { present: true, value: JSON.parse(src.slice(i, end)) };
      i = end;
    } else if (ch === '{' || ch === '[') {
      const end = scanBalancedJsonEnd(src, i);
      cell = { present: true, value: JSON.parse(src.slice(i, end)) };
      i = end;
    } else {
      const cellStart = i;
      while (i < src.length && src[i] !== ',' && src[i] !== '\n' && src[i] !== '\r') i++;
      const raw = src.slice(cellStart, i);
      if (raw === '~') cell = { present: false, value: undefined };
      else if (raw === 'null') cell = { present: true, value: null };
      else if (raw === 'true') cell = { present: true, value: true };
      else if (raw === 'false') cell = { present: true, value: false };
      else if (NUMBER_LIKE.test(raw)) cell = { present: true, value: Number(raw) };
      else cell = { present: true, value: raw };
    }

    cells.push(cell);

    if (cells.length < expectedCols) {
      if (src[i] !== ',') {
        throw new Error(
          `Expected ',' after column ${cells.length} at offset ${i} (expected ${expectedCols} columns)`
        );
      }
      i++;
    }
  }

  // Advance past optional CR/LF
  if (src[i] === '\r' && src[i + 1] === '\n') i += 2;
  else if (src[i] === '\n' || src[i] === '\r') i += 1;

  return { cells, nextIndex: i };
}

function buildRowObject(keys: string[], cells: ParsedCell[]): Record<string, unknown> {
  const obj: Record<string, unknown> = {};
  for (let c = 0; c < keys.length; c++) {
    if (!cells[c].present) continue;
    Object.defineProperty(obj, keys[c], {
      value: cells[c].value,
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }
  return obj;
}

function parseTableAt(
  src: string,
  startIndex: number,
  prefix: string,
  allowOmittedCount: boolean
): { value: Record<string, unknown>[]; nextIndex: number } {
  let i = startIndex + prefix.length;
  let rowCount: number | null = null;

  if (src[i] === '(') {
    const closeParen = src.indexOf(')', i);
    if (closeParen === -1) throw new Error(`Unterminated row count at offset ${i}`);
    const countStr = src.slice(i + 1, closeParen);
    if (!/^\d+$/.test(countStr)) {
      throw new Error(`Invalid TKX row count '${countStr}' at offset ${i}`);
    }
    rowCount = Number(countStr);
    i = closeParen + 1;
  } else if (!allowOmittedCount) {
    throw new Error(`Missing row count in nested @t table at offset ${startIndex}`);
  }

  const { keys, nextIndex } = parseHeaderKeys(src, i);
  i = nextIndex;

  if (src[i] === '\r' && src[i + 1] === '\n') i += 2;
  else if (src[i] === '\n' || src[i] === '\r') i += 1;

  const rows: Record<string, unknown>[] = [];
  if (rowCount !== null) {
    for (let r = 0; r < rowCount; r++) {
      if (i >= src.length) {
        throw new Error(`TKX table truncated: expected ${rowCount} rows, got ${r}`);
      }
      const parsed = parseRow(src, i, keys.length);
      rows.push(buildRowObject(keys, parsed.cells));
      i = parsed.nextIndex;
    }
  } else {
    while (i < src.length) {
      // Skip trailing blank lines
      if (src[i] === '\n' || src[i] === '\r') {
        i++;
        continue;
      }
      const parsed = parseRow(src, i, keys.length);
      rows.push(buildRowObject(keys, parsed.cells));
      i = parsed.nextIndex;
    }
  }

  return { value: rows, nextIndex: i };
}

function parseEmbeddedJson(src: string, startIndex: number): unknown {
  let i = startIndex;

  const skipWs = () => {
    while (i < src.length && /\s/.test(src[i])) i++;
  };

  const parseValue = (): unknown => {
    skipWs();
    if (src.startsWith('@t(', i)) {
      const table = parseTableAt(src, i, '@t', false);
      i = table.nextIndex;
      return table.value;
    }
    const ch = src[i];
    if (ch === '{') {
      i++;
      const obj: Record<string, unknown> = {};
      skipWs();
      if (src[i] === '}') {
        i++;
        return obj;
      }
      while (i < src.length) {
        skipWs();
        if (src[i] !== '"') throw new Error(`Expected JSON object key at offset ${i}`);
        const keyEnd = scanJsonStringEnd(src, i);
        const key = JSON.parse(src.slice(i, keyEnd)) as string;
        i = keyEnd;
        skipWs();
        if (src[i] !== ':') throw new Error(`Expected ':' after key at offset ${i}`);
        i++;
        const val = parseValue();
        Object.defineProperty(obj, key, {
          value: val,
          enumerable: true,
          writable: true,
          configurable: true,
        });
        skipWs();
        if (src[i] === ',') {
          i++;
          continue;
        }
        if (src[i] === '}') {
          i++;
          return obj;
        }
        throw new Error(`Expected ',' or '}' at offset ${i}`);
      }
      throw new Error('Unterminated JSON object');
    }
    if (ch === '[') {
      i++;
      const arr: unknown[] = [];
      skipWs();
      if (src[i] === ']') {
        i++;
        return arr;
      }
      while (i < src.length) {
        arr.push(parseValue());
        skipWs();
        if (src[i] === ',') {
          i++;
          continue;
        }
        if (src[i] === ']') {
          i++;
          return arr;
        }
        throw new Error(`Expected ',' or ']' at offset ${i}`);
      }
      throw new Error('Unterminated JSON array');
    }
    if (ch === '"') {
      const end = scanJsonStringEnd(src, i);
      const val = JSON.parse(src.slice(i, end));
      i = end;
      return val;
    }
    if (src.startsWith('true', i)) {
      i += 4;
      return true;
    }
    if (src.startsWith('false', i)) {
      i += 5;
      return false;
    }
    if (src.startsWith('null', i)) {
      i += 4;
      return null;
    }
    const numMatch = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(src.slice(i));
    if (numMatch) {
      i += numMatch[0].length;
      return Number(numMatch[0]);
    }
    throw new Error(`Unexpected token at offset ${i}: ${src.slice(i, i + 20)}`);
  };

  const result = parseValue();
  skipWs();
  if (i < src.length) {
    throw new Error(`Trailing content at offset ${i}: ${src.slice(i, i + 20)}`);
  }
  return result;
}

/**
 * Losslessly decodes a TKX tabular payload (`@tkx:v1 table` or `@tkx:v1 json`) back to JS value.
 * Also accepts standard JSON as pass-through.
 */
export function unpackJson(input: string): unknown {
  const trimmed = input.trimStart();
  if (trimmed.startsWith(TKX_TABLE_HEADER)) {
    const { value, nextIndex } = parseTableAt(trimmed, 0, TKX_TABLE_HEADER, true);
    if (trimmed.slice(nextIndex).trim().length > 0) {
      throw new Error(`Trailing content after TKX table: ${trimmed.slice(nextIndex, nextIndex + 40)}`);
    }
    return value;
  }
  if (trimmed.startsWith(TKX_JSON_HEADER)) {
    const newline = trimmed.indexOf('\n');
    if (newline === -1) throw new Error('Empty @tkx:v1 json payload');
    return parseEmbeddedJson(trimmed, newline + 1);
  }
  return JSON.parse(input);
}

export function isTkxJson(input: string): boolean {
  const trimmed = input.trimStart();
  return trimmed.startsWith(TKX_TABLE_HEADER) || trimmed.startsWith(TKX_JSON_HEADER);
}
