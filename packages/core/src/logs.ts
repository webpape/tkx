export const TKX_LOGS_HEADER = '@tkx:v1 logs';

export interface PackLogsOptions {
  /** Keep max N unique patterns (default: unlimited). */
  limit?: number;
  /** Strip stack trace frames inside node_modules / site-packages / vendor (default: true). */
  trimVendorFrames?: boolean;
  /** Preserve first/last timestamp hints per grouped pattern (default: false). */
  keepTime?: boolean;
}

const ANSI_RE = /\x1b\[[0-9;]*[A-Za-z]/g;
const ISO_TS_RE = /\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?\b/g;
const CLOCK_TS_RE = /\b\d{2}:\d{2}:\d{2}(?:\.\d+)?\b/g;
const UUID_RE = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const HEX_ADDR_RE = /\b0x[0-9a-f]{4,}\b/gi;
const REQ_ID_RE = /\b(req|trace|span|cid|job|corr|sess)[_-][A-Za-z0-9]{6,}\b/gi;
const LONG_NUM_RE = /\b\d{5,}\b/g;
const DURATION_RE = /\b\d+(?:\.\d+)?(ms|s)\b/g;
const VENDOR_FRAME_RE =
  /^\s*(?:at\s+.*(?:node_modules|internal\/|node:|site-packages|vendor\/|venv\/)|File\s+".*(?:site-packages|dist-packages|lib\/python))/i;

interface LogGroup {
  pattern: string;
  count: number;
  firstTime?: string;
  lastTime?: string;
}

function extractTime(line: string): string | undefined {
  const iso = line.match(ISO_TS_RE)?.[0];
  if (iso) return iso.slice(11, 19);
  return line.match(CLOCK_TS_RE)?.[0];
}

function normalizeLogLine(raw: string): string {
  return raw
    .replace(ISO_TS_RE, '')
    .replace(CLOCK_TS_RE, '')
    .replace(UUID_RE, '<uuid>')
    .replace(HEX_ADDR_RE, '<hex>')
    .replace(REQ_ID_RE, '$1_<id>')
    .replace(LONG_NUM_RE, '<num>')
    .replace(DURATION_RE, '<t>$1')
    .replace(/^[\s[\]()|:,-]+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Lossily deduplicates noisy logs, collapsing timestamps/IDs/durations into grouped counts.
 */
export function packLogs(input: string, options: PackLogsOptions = {}): string {
  const trimVendorFrames = options.trimVendorFrames ?? true;
  const keepTime = options.keepTime ?? false;
  const rawLines = input.replace(ANSI_RE, '').split(/\r?\n/);

  const groups = new Map<string, LogGroup>();
  let droppedVendorFrames = 0;
  let nonEmptyLines = 0;

  for (const raw of rawLines) {
    if (!raw.trim()) continue;
    nonEmptyLines++;

    if (trimVendorFrames && VENDOR_FRAME_RE.test(raw)) {
      droppedVendorFrames++;
      continue;
    }

    const time = keepTime ? extractTime(raw) : undefined;
    const pattern = normalizeLogLine(raw);
    if (!pattern) continue;

    const existing = groups.get(pattern);
    if (existing) {
      existing.count++;
      if (time) existing.lastTime = time;
    } else {
      groups.set(pattern, { pattern, count: 1, firstTime: time, lastTime: time });
    }
  }

  let entries = Array.from(groups.values());
  const totalUnique = entries.length;
  let truncated = 0;

  if (options.limit && options.limit > 0 && entries.length > options.limit) {
    entries = [...entries].sort((a, b) => b.count - a.count).slice(0, options.limit);
    truncated = totalUnique - entries.length;
  }

  const meta: string[] = [`${nonEmptyLines}L→${entries.length}p`];
  if (droppedVendorFrames > 0) meta.push(`-${droppedVendorFrames} vendor frames`);
  if (truncated > 0) meta.push(`+${truncated} omitted`);

  const out: string[] = [`${TKX_LOGS_HEADER} (${meta.join(', ')})`];
  for (const g of entries) {
    const prefix = g.count > 1 ? `x${g.count} ` : '';
    const timeHint =
      keepTime && g.firstTime
        ? g.lastTime && g.lastTime !== g.firstTime
          ? ` [${g.firstTime}..${g.lastTime}]`
          : ` [${g.firstTime}]`
        : '';
    out.push(`${prefix}${g.pattern}${timeHint}`);
  }

  return out.join('\n');
}
