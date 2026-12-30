import fs from 'node:fs';
import path from 'node:path';
import { formatMetrics, measureSavings, pack, countTokens } from '@tkx/core';
import { outlineSource } from '@tkx/ast';
import { genApiFromSpec, genFromSpec, genTestsFromSpec } from '@tkx/gen';

async function main() {
  console.log('=== TKX Real BPE Benchmarks (o200k_base) ===\n');

  // 1. Pretty JSON array of 50 orders
  const orders = Array.from({ length: 50 }, (_, i) => ({
    id: 1000 + i,
    client: `Client ${i + 1}`,
    email: `client${i + 1}@example.com`,
    amount: Number((45.5 + i * 12.25).toFixed(2)),
    currency: 'CAD',
    status: i % 3 === 0 ? 'Paid' : i % 3 === 1 ? 'Pending' : 'Refunded',
  }));
  const prettyJson = JSON.stringify(orders, null, 2);
  const minJson = JSON.stringify(orders);
  const packedJson = pack(prettyJson, { mode: 'json' });
  console.log(formatMetrics(packedJson.metrics, 'JSON 50 orders (vs pretty)'));
  console.log(formatMetrics(measureSavings(minJson, packedJson.output), 'JSON 50 orders (vs minified)'));

  // 2. API envelope with nested array
  const apiResp = JSON.stringify(
    { ok: true, page: 1, perPage: 50, total: 1240, data: orders },
    null,
    2
  );
  const packedApi = pack(apiResp, { mode: 'json' });
  console.log(formatMetrics(packedApi.metrics, 'API envelope (vs pretty)'));

  // 3. Repeated noisy logs (120 lines)
  const logLines: string[] = [];
  for (let i = 0; i < 40; i++) {
    logLines.push(
      `2026-12-30T02:${String(Math.floor(i / 2)).padStart(2, '0')}:${String((i * 13) % 60).padStart(2, '0')}Z [ERROR] req_xYz1234${i} Connection timeout to postgres://db:5432 after ${250 + i}ms`
    );
    logLines.push('    at Pool.query (/srv/app/node_modules/pg-pool/index.js:42:11)');
    logLines.push('    at async OrderRepo.find (/srv/app/src/orders.ts:88:17)');
  }
  const rawLogs = logLines.join('\n');
  const packedLogs = pack(rawLogs, { mode: 'logs' });
  console.log(formatMetrics(packedLogs.metrics, 'Logs 120 lines (lossy dedup)'));

  // 4. Real source files from tkx itself (AST outline)
  const files = [
    'packages/core/src/table.ts',
    'packages/ast/src/outline.ts',
    'packages/cli/src/index.ts',
  ];
  console.log('');
  for (const rel of files) {
    const abs = path.resolve(rel);
    const src = fs.readFileSync(abs, 'utf8');
    const outlined = await outlineSource(src, 'typescript', rel);
    console.log(formatMetrics(measureSavings(src, outlined.formatted), `AST outline ${rel}`));
  }

  // 5. Cross-language gen model (output compression: code tokens -> spec tokens)
  const spec = 'Order{id:int!,client:str!,email:str?,amt:num!,currency:str="CAD",status:"Paid"|"Pending"|"Refunded"="Pending",tags:str[]=[],note:str?=null}';
  console.log('\n--- gen model (output tokens saved vs writing target directly) ---');
  for (const lang of ['ts', 'py', 'java', 'cs', 'go', 'rs', 'php', 'sql', 'c', 'cpp'] as const) {
    const { code } = genFromSpec(spec, lang);
    console.log(formatMetrics(measureSavings(code, spec), `gen:${lang}`));
  }
  const zod = genFromSpec(spec, 'ts', 'zod');
  console.log(formatMetrics(measureSavings(zod.code, spec), 'gen:ts+zod'));

  // 6. gen test & gen api (output compression)
  const testSpec = `add(a:int, b:int)->int\npos | 1, 2 => 3\nneg | -5, 5 => 0\nzero | 0, 0 => 0\nbig | 100, 250 => 350`;
  console.log('\n--- gen test (output tokens saved) ---');
  for (const lang of ['ts', 'py', 'go', 'php', 'java', 'cs'] as const) {
    const { code } = genTestsFromSpec(testSpec, lang);
    console.log(formatMetrics(measureSavings(code, testSpec), `test:${lang}`));
  }

  const apiSpec = `Order /api/orders CRUD auth\nInvoice /api/invoices [GET, GET/:id, POST]`;
  console.log('\n--- gen api (output tokens saved) ---');
  for (const lang of ['ts', 'py', 'go', 'php', 'java', 'cs', 'rs'] as const) {
    const { code } = genApiFromSpec(apiSpec, lang);
    console.log(formatMetrics(measureSavings(code, apiSpec), `api:${lang}`));
  }

  // 7. Skill overhead check
  const skillText = fs.readFileSync(path.resolve('skills/tkx/SKILL.md'), 'utf8');
  console.log(`\nSkill size (tax): ${countTokens(skillText)} tokens (${skillText.split('\n').length} lines)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
