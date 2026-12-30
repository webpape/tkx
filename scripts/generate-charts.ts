import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const RESULTS_PATH = path.join(ROOT, 'examples', 'medium-orders', 'results.json');
const OUT_DIR = path.join(ROOT, 'docs', 'assets');

interface LangResult {
  code: string;
  label: string;
  nativeCreate: number;
  modelsTok: number;
  apiTok: number;
  testsTok: number;
  fullReadTok: number;
  outlineReadTok: number;
  mod1ClassicIn: number;
  mod1ClassicOut: number;
  mod1TkxIn: number;
  mod1TkxOut: number;
  mod2ClassicOut: number;
  mod2TkxOut: number;
  mod3ClassicOut: number;
  mod3TkxOut: number;
}

interface BenchmarkResults {
  encoding: string;
  skillTokens: number;
  specCreateTokens: number;
  specMod2Tokens: number;
  specMod3Tokens: number;
  data: {
    ordersJson: { beforeTokens: number; afterTokens: number; savingsPct: number };
    serverLog: { beforeTokens: number; afterTokens: number; savingsPct: number };
  };
  languages: LangResult[];
}

function fmt(n: number): string {
  return n.toLocaleString('en-US');
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function buildSessionChart(data: BenchmarkResults): string {
  const width = 920;
  const rows = data.languages
    .map((l) => {
      const classicMod = l.mod1ClassicIn + l.mod1ClassicOut + l.mod2ClassicOut + l.mod3ClassicOut;
      const tkxMod = l.mod1TkxIn + l.mod1TkxOut + l.mod2TkxOut + l.mod3TkxOut;
      const classicTotal =
        l.nativeCreate +
        l.fullReadTok +
        data.data.ordersJson.beforeTokens +
        data.data.serverLog.beforeTokens +
        classicMod;
      const tkxWork =
        data.specCreateTokens +
        l.outlineReadTok +
        data.data.ordersJson.afterTokens +
        data.data.serverLog.afterTokens +
        tkxMod;
      const tkxTotal = data.skillTokens + tkxWork;
      const savedPct = ((classicTotal - tkxTotal) / classicTotal) * 100;
      const shortName =
        l.code === 'ts'
          ? 'TypeScript'
          : l.code === 'py'
            ? 'Python'
            : l.code === 'go'
              ? 'Go'
              : l.code === 'php'
                ? 'PHP 8.2+'
                : l.code === 'java'
                  ? 'Java 21'
                  : l.code === 'cs'
                    ? 'C# (.NET)'
                    : 'Rust';
      return { shortName, code: l.code, classicTotal, tkxWork, tkxTotal, savedPct };
    })
    .sort((a, b) => b.savedPct - a.savedPct);

  const rowHeight = 62;
  const topPad = 112;
  const bottomPad = 48;
  const height = topPad + rows.length * rowHeight + bottomPad;

  const labelX = 28;
  const barX = 148;
  const maxBarW = 590;
  const maxVal = 10000;
  const badgeX = 815;

  const scale = (v: number) => Math.max(4, Math.round((v / maxVal) * maxBarW));

  const gridLines = [0, 2000, 4000, 6000, 8000, 10000].map((tick) => {
    const x = barX + scale(tick);
    return `
      <line x1="${x}" y1="${topPad - 12}" x2="${x}" y2="${topPad + rows.length * rowHeight - 10}" stroke="#21262d" stroke-width="1" stroke-dasharray="3,4"/>
      <text x="${x}" y="${topPad + rows.length * rowHeight + 12}" fill="#8b949e" font-size="11" text-anchor="middle">${tick === 0 ? '0' : `${tick / 1000}k`}</text>`;
  });

  const barRows = rows.map((r, i) => {
    const y = topPad + i * rowHeight;
    const classicW = scale(r.classicTotal);
    const workW = scale(r.tkxWork);
    const skillW = scale(data.skillTokens);
    const tkxTotalW = workW + skillW;

    return `
      <g>
        <text x="${labelX}" y="${y + 21}" fill="#e6edf3" font-size="14" font-weight="600">${esc(r.shortName)}</text>
        <text x="${labelX}" y="${y + 38}" fill="#8b949e" font-size="11">${fmt(r.classicTotal - r.tkxTotal)} saved</text>

        <!-- Classic bar -->
        <rect x="${barX}" y="${y + 5}" width="${classicW}" height="18" rx="4" fill="#6e7681"/>
        <text x="${barX + classicW + 8}" y="${y + 18}" fill="#c9d1d9" font-size="11" font-weight="500">${fmt(r.classicTotal)}</text>

        <!-- TKX bar (work + skill overhead) -->
        <rect x="${barX}" y="${y + 27}" width="${workW}" height="18" rx="4" fill="url(#tkxGreen)"/>
        <rect x="${barX + workW - 2}" y="${y + 27}" width="${skillW + 2}" height="18" rx="4" fill="#d29922"/>
        <text x="${barX + tkxTotalW + 8}" y="${y + 40}" fill="#3fb950" font-size="11" font-weight="700">${fmt(r.tkxTotal)}</text>

        <!-- Savings badge -->
        <rect x="${badgeX}" y="${y + 14}" width="76" height="24" rx="12" fill="#1b3a25" stroke="#2ea043" stroke-width="1"/>
        <text x="${badgeX + 38}" y="${y + 30}" fill="#3fb950" font-size="12" font-weight="700" text-anchor="middle">-${r.savedPct.toFixed(1)}%</text>
      </g>`;
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="TKX full session token benchmark across 7 languages">
  <defs>
    <linearGradient id="tkxGreen" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#238636"/>
      <stop offset="100%" stop-color="#3fb950"/>
    </linearGradient>
    <style>
      text { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif; }
    </style>
  </defs>

  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="12" fill="#0d1117" stroke="#30363d"/>

  <!-- Header -->
  <text x="28" y="38" fill="#f0f6fc" font-size="20" font-weight="700">Orders API — Full Session Token Benchmark</text>
  <text x="28" y="59" fill="#8b949e" font-size="12.5">Creation + Exploration (4 files, JSON, logs) + 3 Follow-up Edits · Exact BPE (o200k_base)</text>

  <!-- Legend -->
  <g transform="translate(28, 76)">
    <rect x="0" y="0" width="12" height="12" rx="3" fill="#6e7681"/>
    <text x="18" y="10" fill="#c9d1d9" font-size="11.5">Classic workflow</text>

    <rect x="135" y="0" width="12" height="12" rx="3" fill="#2ea043"/>
    <text x="153" y="10" fill="#c9d1d9" font-size="11.5">tkx workflow</text>

    <rect x="255" y="0" width="12" height="12" rx="3" fill="#d29922"/>
    <text x="273" y="10" fill="#c9d1d9" font-size="11.5">SKILL.md overhead (${data.skillTokens} tokens)</text>
  </g>

  ${gridLines.join('\n')}
  ${barRows.join('\n')}

  <text x="${barX + maxBarW / 2}" y="${height - 14}" fill="#8b949e" font-size="11" text-anchor="middle">Total tokens (input + output, lower is better)</text>
</svg>
`;
}

function buildBreakdownChart(data: BenchmarkResults): string {
  const width = 920;
  const height = 390;

  const avg = (fn: (l: LangResult) => number) =>
    Math.round(data.languages.reduce((s, l) => s + fn(l), 0) / data.languages.length);

  const panels = [
    {
      title: '1. Initial Creation',
      subtitle: 'models + CRUD API + tests (avg. 7 langs)',
      before: avg((l) => l.nativeCreate),
      after: data.specCreateTokens,
      tag: 'Output',
    },
    {
      title: '2. Code Exploration',
      subtitle: '4 files full vs tkx outline (avg. 7 langs)',
      before: avg((l) => l.fullReadTok),
      after: avg((l) => l.outlineReadTok),
      tag: 'Input',
    },
    {
      title: '3. Data & Logs',
      subtitle: '30 orders JSON + 90L server logs',
      before: data.data.ordersJson.beforeTokens + data.data.serverLog.beforeTokens,
      after: data.data.ordersJson.afterTokens + data.data.serverLog.afterTokens,
      tag: 'Input',
    },
    {
      title: '4. 3 Follow-up Edits',
      subtitle: 'read+patch, schema v2, tests v2 (avg.)',
      before: avg(
        (l) => l.mod1ClassicIn + l.mod1ClassicOut + l.mod2ClassicOut + l.mod3ClassicOut
      ),
      after: avg((l) => l.mod1TkxIn + l.mod1TkxOut + l.mod2TkxOut + l.mod3TkxOut),
      tag: 'In + Out',
    },
  ];

  const cardW = 420;
  const cardH = 122;
  const startX = 28;
  const startY = 88;
  const gapX = 24;
  const gapY = 20;

  const cards = panels.map((p, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = startX + col * (cardW + gapX);
    const y = startY + row * (cardH + gapY);
    const maxW = 300;
    const beforeW = maxW;
    const afterW = Math.max(6, Math.round((p.after / p.before) * maxW));
    const savedPct = ((p.before - p.after) / p.before) * 100;

    return `
    <g transform="translate(${x}, ${y})">
      <rect x="0" y="0" width="${cardW}" height="${cardH}" rx="10" fill="#161b22" stroke="#30363d"/>
      <text x="18" y="28" fill="#f0f6fc" font-size="14.5" font-weight="700">${esc(p.title)}</text>
      <text x="18" y="46" fill="#8b949e" font-size="11">${esc(p.subtitle)}</text>

      <!-- Tag pill -->
      <rect x="${cardW - 80}" y="14" width="64" height="20" rx="10" fill="#21262d" stroke="#30363d"/>
      <text x="${cardW - 48}" y="28" fill="#c9d1d9" font-size="10.5" font-weight="600" text-anchor="middle">${esc(p.tag)}</text>

      <!-- Classic bar -->
      <rect x="18" y="64" width="${beforeW}" height="16" rx="4" fill="#6e7681"/>
      <text x="${18 + beforeW + 10}" y="76" fill="#c9d1d9" font-size="11.5" font-weight="600">${fmt(p.before)}</text>

      <!-- TKX bar -->
      <rect x="18" y="88" width="${afterW}" height="16" rx="4" fill="url(#bdGreen)"/>
      <text x="${18 + afterW + 10}" y="100" fill="#3fb950" font-size="11.5" font-weight="700">${fmt(p.after)}  (-${savedPct.toFixed(1)}%)</text>
    </g>`;
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="TKX token savings breakdown by workflow phase">
  <defs>
    <linearGradient id="bdGreen" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#238636"/>
      <stop offset="100%" stop-color="#3fb950"/>
    </linearGradient>
    <style>
      text { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif; }
    </style>
  </defs>

  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="12" fill="#0d1117" stroke="#30363d"/>

  <text x="28" y="38" fill="#f0f6fc" font-size="20" font-weight="700">Where the Token Savings Come From</text>
  <text x="28" y="59" fill="#8b949e" font-size="12.5">Breakdown by workflow phase · Classic (gray) vs tkx (green) · o200k_base</text>

  ${cards.join('\n')}

  <text x="${width / 2}" y="${height - 14}" fill="#8b949e" font-size="10.5" text-anchor="middle">Generated automatically from examples/medium-orders/results.json · yarn bench:charts</text>
</svg>
`;
}

function buildSocialPreview(data: BenchmarkResults): string {
  const width = 1280;
  const height = 640;
  const bars = [
    { name: 'Go', classic: 9189, tkx: 3026, pct: '-67.1%' },
    { name: 'PHP 8.2+', classic: 8513, tkx: 2986, pct: '-64.9%' },
    { name: 'TypeScript', classic: 8366, tkx: 2988, pct: '-64.3%' },
    { name: 'Rust', classic: 8200, tkx: 2979, pct: '-63.7%' },
    { name: 'C# (.NET)', classic: 7511, tkx: 2929, pct: '-61.0%' },
    { name: 'Python', classic: 7900, tkx: 3117, pct: '-60.5%' },
    { name: 'Java 21', classic: 7995, tkx: 3304, pct: '-58.7%' },
  ];
  const barRows = bars.map((b, i) => {
    const y = 166 + i * 54;
    const cw = Math.round((b.classic / 9500) * 320);
    const tw = Math.round((b.tkx / 9500) * 320);
    return `
      <text x="690" y="${y + 16}" fill="#e6edf3" font-size="14" font-weight="600">${esc(b.name)}</text>
      <rect x="786" y="${y}" width="${cw}" height="14" rx="4" fill="#484f58"/>
      <rect x="786" y="${y + 18}" width="${tw}" height="14" rx="4" fill="url(#spGreen)"/>
      <text x="${786 + cw + 12}" y="${y + 12}" fill="#8b949e" font-size="12">${fmt(b.classic)}</text>
      <text x="${786 + tw + 12}" y="${y + 30}" fill="#3fb950" font-size="12" font-weight="700">${fmt(b.tkx)} (${b.pct})</text>`;
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="tkx social preview banner">
  <defs>
    <linearGradient id="spBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0d1117"/>
      <stop offset="100%" stop-color="#111827"/>
    </linearGradient>
    <linearGradient id="spGreen" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#238636"/>
      <stop offset="100%" stop-color="#3fb950"/>
    </linearGradient>
    <style>
      text { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif; }
    </style>
  </defs>

  <rect width="${width}" height="${height}" fill="url(#spBg)"/>
  <circle cx="240" cy="120" r="280" fill="#2ea043" opacity="0.08"/>
  <rect x="24" y="24" width="${width - 48}" height="${height - 48}" rx="20" fill="none" stroke="#30363d" stroke-width="1.5"/>

  <!-- Left column: Hero -->
  <rect x="72" y="78" width="84" height="36" rx="18" fill="#1b3a25" stroke="#2ea043"/>
  <text x="114" y="102" fill="#3fb950" font-size="16" font-weight="700" text-anchor="middle">tkx</text>
  <text x="174" y="102" fill="#8b949e" font-size="15" font-weight="500">CLI + Agent Skill · v0.2.1</text>

  <text x="72" y="182" fill="#f0f6fc" font-size="52" font-weight="800">Cut LLM Coding</text>
  <text x="72" y="242" fill="#f0f6fc" font-size="52" font-weight="800">Tokens by <tspan fill="#3fb950">60-96%</tspan></text>

  <text x="72" y="294" fill="#c9d1d9" font-size="20">Shrink both what AI agents read and write:</text>
  <text x="72" y="324" fill="#8b949e" font-size="18">AST outlines &amp; symbol edits · JSON/log packing · codegen</text>

  <!-- Stat pills -->
  <g transform="translate(72, 368)">
    <rect x="0" y="0" width="250" height="72" rx="12" fill="#161b22" stroke="#30363d"/>
    <text x="20" y="32" fill="#3fb950" font-size="24" font-weight="800">-95.8%</text>
    <text x="20" y="54" fill="#8b949e" font-size="13">on 174-file Vue/Express repo</text>

    <rect x="268" y="0" width="250" height="72" rx="12" fill="#161b22" stroke="#30363d"/>
    <text x="288" y="32" fill="#3fb950" font-size="24" font-weight="800">~3x faster</text>
    <text x="288" y="54" fill="#8b949e" font-size="13">warm AST cache (0.14s / 174 files)</text>
  </g>

  <!-- Install command -->
  <rect x="72" y="476" width="518" height="58" rx="12" fill="#161b22" stroke="#2ea043"/>
  <text x="98" y="512" fill="#f0f6fc" font-size="20" font-weight="600">$ npm i -g @webpape/tkx</text>

  <text x="72" y="576" fill="#8b949e" font-size="14">10+ languages + Vue, React &amp; Angular · Pure WASM · o200k_base verified</text>

  <!-- Right column: Mini chart card -->
  <rect x="660" y="78" width="548" height="482" rx="16" fill="#161b22" stroke="#30363d"/>
  <text x="690" y="118" fill="#f0f6fc" font-size="18" font-weight="700">Full Session Benchmark (o200k_base)</text>
  <text x="690" y="140" fill="#8b949e" font-size="12.5">Classic (gray) vs tkx incl. ${data.skillTokens}-tok SKILL.md (green)</text>
  ${barRows.join('\n')}
</svg>
`;
}

function main(): void {
  const data = JSON.parse(fs.readFileSync(RESULTS_PATH, 'utf8')) as BenchmarkResults;
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const sessionPath = path.join(OUT_DIR, 'benchmark-session.svg');
  const breakdownPath = path.join(OUT_DIR, 'benchmark-breakdown.svg');
  const socialPath = path.join(OUT_DIR, 'social-preview.svg');

  fs.writeFileSync(sessionPath, buildSessionChart(data), 'utf8');
  fs.writeFileSync(breakdownPath, buildBreakdownChart(data), 'utf8');
  fs.writeFileSync(socialPath, buildSocialPreview(data), 'utf8');

  console.log(
    `Generated:\n  - ${path.relative(ROOT, sessionPath)}\n  - ${path.relative(ROOT, breakdownPath)}\n  - ${path.relative(ROOT, socialPath)}`
  );
}

main();
