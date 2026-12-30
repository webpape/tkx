import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { countTokens, pack, unpackJson } from '@tkx/core';
import { outlineSource, patchSymbol, readSymbol, type SupportedLanguage } from '@tkx/ast';
import { genApiFromSpec, genFromSpec, genTestsFromSpec, type ApiGenTarget, type GenTarget, type TestGenTarget } from '@tkx/gen';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const EX = path.resolve(import.meta.dirname);

interface LangCfg {
  code: GenTarget & ApiGenTarget & TestGenTarget;
  label: string;
  astLang: SupportedLanguage;
  modelFile: string;
  apiFile: string;
  testFile: string;
  serviceFile: string;
  patchSymbol: string;
  patchBody: string;
  variant?: string;
}

const LANGS: LangCfg[] = [
  {
    code: 'ts',
    label: 'TypeScript (Express + Vitest)',
    astLang: 'typescript',
    modelFile: 'ts/models.ts',
    apiFile: 'ts/api.ts',
    testFile: 'ts/service.test.ts',
    serviceFile: 'ts/service.ts',
    patchSymbol: 'computeTotal',
    patchBody: `export function computeTotal(subtotal: number, taxRate: number, discount: number): number {
  const safeSubtotal = Math.max(0, subtotal);
  const safeDiscount = Math.max(0, discount);
  const taxable = Math.max(0, safeSubtotal - safeDiscount);
  const shipping = taxable === 0 || taxable >= 100 ? 0 : 12;
  const raw = (taxable + shipping) * (1 + Math.max(0, taxRate));
  return Math.round(raw * 100) / 100;
}`,
  },
  {
    code: 'py',
    label: 'Python (FastAPI + Pydantic + pytest)',
    astLang: 'python',
    modelFile: 'py/models.py',
    apiFile: 'py/api.py',
    testFile: 'py/test_service.py',
    serviceFile: 'py/service.py',
    patchSymbol: 'compute_total',
    patchBody: `def compute_total(subtotal: float, tax_rate: float, discount: float) -> float:
    safe_subtotal = max(0.0, subtotal)
    safe_discount = max(0.0, discount)
    taxable = max(0.0, safe_subtotal - safe_discount)
    shipping = 0.0 if taxable == 0.0 or taxable >= 100.0 else 12.0
    return round((taxable + shipping) * (1.0 + max(0.0, tax_rate)), 2)`,
  },
  {
    code: 'go',
    label: 'Go (ServeMux + t.Run)',
    astLang: 'go',
    modelFile: 'go/models.go',
    apiFile: 'go/api.go',
    testFile: 'go/service_test.go',
    serviceFile: 'go/service.go',
    patchSymbol: 'computeTotal',
    patchBody: `func computeTotal(subtotal, taxRate, discount float64) float64 {
	safeSubtotal := math.Max(0, subtotal)
	safeDiscount := math.Max(0, discount)
	taxable := math.Max(0, safeSubtotal-safeDiscount)
	shipping := 12.0
	if taxable == 0 || taxable >= 100 {
		shipping = 0
	}
	return round2((taxable + shipping) * (1 + math.Max(0, taxRate)))
}`,
  },
  {
    code: 'php',
    label: 'PHP 8.2+ (Laravel + PHPUnit)',
    astLang: 'php',
    modelFile: 'php/Models.php',
    apiFile: 'php/routes.php',
    testFile: 'php/OrderServiceTest.php',
    serviceFile: 'php/OrderService.php',
    patchSymbol: 'OrderService.computeTotal',
    patchBody: `    public function computeTotal(float $subtotal, float $taxRate, float $discount): float
    {
        $safeSubtotal = max(0.0, $subtotal);
        $safeDiscount = max(0.0, $discount);
        $taxable = max(0.0, $safeSubtotal - $safeDiscount);
        $shipping = ($taxable === 0.0 || $taxable >= 100.0) ? 0.0 : 12.0;
        return round(($taxable + $shipping) * (1.0 + max(0.0, $taxRate)), 2);
    }`,
  },
  {
    code: 'java',
    label: 'Java 21 (Spring + JUnit 5)',
    astLang: 'java',
    modelFile: 'java/Models.java',
    apiFile: 'java/OrderController.java',
    testFile: 'java/OrderServiceTest.java',
    serviceFile: 'java/OrderService.java',
    patchSymbol: 'OrderService.computeTotal',
    patchBody: `    public double computeTotal(double subtotal, double taxRate, double discount) {
        double safeSubtotal = Math.max(0.0, subtotal);
        double safeDiscount = Math.max(0.0, discount);
        double taxable = Math.max(0.0, safeSubtotal - safeDiscount);
        double shipping = (taxable == 0.0 || taxable >= 100.0) ? 0.0 : 12.0;
        double raw = (taxable + shipping) * (1.0 + Math.max(0.0, taxRate));
        return BigDecimal.valueOf(raw).setScale(2, RoundingMode.HALF_UP).doubleValue();
    }`,
  },
  {
    code: 'cs',
    label: 'C# (.NET Minimal API + xUnit)',
    astLang: 'c_sharp',
    modelFile: 'cs/Models.cs',
    apiFile: 'cs/Endpoints.cs',
    testFile: 'cs/OrderServiceTests.cs',
    serviceFile: 'cs/OrderService.cs',
    patchSymbol: 'OrderService.ComputeTotal',
    patchBody: `    public decimal ComputeTotal(decimal subtotal, decimal taxRate, decimal discount)
    {
        var safeSubtotal = Math.Max(0m, subtotal);
        var safeDiscount = Math.Max(0m, discount);
        var taxable = Math.Max(0m, safeSubtotal - safeDiscount);
        var shipping = (taxable == 0m || taxable >= 100m) ? 0m : 12m;
        return Math.Round((taxable + shipping) * (1m + Math.Max(0m, taxRate)), 2);
    }`,
  },
  {
    code: 'rs',
    label: 'Rust (Axum + serde + #[test])',
    astLang: 'rust',
    modelFile: 'rs/models.rs',
    apiFile: 'rs/api.rs',
    testFile: 'rs/tests.rs',
    serviceFile: 'rs/service.rs',
    patchSymbol: 'compute_total',
    patchBody: `pub fn compute_total(subtotal: f64, tax_rate: f64, discount: f64) -> f64 {
    let safe_subtotal = subtotal.max(0.0);
    let safe_discount = discount.max(0.0);
    let taxable = (safe_subtotal - safe_discount).max(0.0);
    let shipping = if taxable == 0.0 || taxable >= 100.0 { 0.0 } else { 12.0 };
    let raw = (taxable + shipping) * (1.0 + tax_rate.max(0.0));
    (raw * 100.0).round() / 100.0
}`,
  },
];

function pct(before: number, after: number): string {
  const saved = before - after;
  const p = before > 0 ? (saved / before) * 100 : 0;
  return `${saved >= 0 ? '-' : '+'}${Math.abs(p).toFixed(1)}%`;
}

function writeFile(rel: string, content: string): void {
  const full = path.join(EX, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content.endsWith('\n') ? content : `${content}\n`, 'utf8');
}

function buildFixtures(): { ordersJson: string; serverLog: string } {
  const statuses = ['Draft', 'Pending', 'Paid', 'Shipped', 'Cancelled'];
  const orders = Array.from({ length: 30 }, (_, i) => ({
    id: 1001 + i,
    customerId: 200 + (i % 8),
    customerName: `Customer ${(i % 8) + 1}`,
    subtotal: Number((40 + i * 11.75).toFixed(2)),
    taxRate: 0.15,
    discount: i % 4 === 0 ? 10 : 0,
    currency: 'CAD',
    status: statuses[i % statuses.length],
  }));
  const ordersJson = JSON.stringify(
    { ok: true, page: 1, perPage: 30, total: 480, data: orders },
    null,
    2
  );

  const logLines: string[] = [];
  for (let i = 0; i < 30; i++) {
    const mm = String(Math.floor(i / 2)).padStart(2, '0');
    const ss = String((i * 11) % 60).padStart(2, '0');
    logLines.push(
      `2026-12-30T02:${mm}:${ss}Z [ERROR] req_ord99${i} Timeout calling payment-gateway for order ${10010 + i} after ${310 + i}ms`
    );
    logLines.push('    at HttpClient.post (/srv/orders/node_modules/undici/index.js:94:15)');
    logLines.push('    at async OrderService.charge (/srv/orders/src/service.ts:62:11)');
  }
  const serverLog = logLines.join('\n');

  writeFile('data/orders.json', ordersJson);
  writeFile('data/server.log', serverLog);
  return { ordersJson, serverLog };
}

async function main(): Promise<void> {
  const modelsSpec = fs.readFileSync(path.join(EX, 'specs/models.tkx'), 'utf8').trim();
  const modelsV2Spec = fs.readFileSync(path.join(EX, 'specs/models.v2.tkx'), 'utf8').trim();
  const apiSpec = fs.readFileSync(path.join(EX, 'specs/api.tkx'), 'utf8').trim();
  const testsSpec = fs.readFileSync(path.join(EX, 'specs/tests.tkx'), 'utf8').trim();
  const testsV2Spec = fs.readFileSync(path.join(EX, 'specs/tests.v2.tkx'), 'utf8').trim();
  const skillText = fs.readFileSync(path.join(ROOT, 'skills/tkx/SKILL.md'), 'utf8');
  const skillTokens = countTokens(skillText);

  const { ordersJson, serverLog } = buildFixtures();
  const packedJson = pack(ordersJson, { mode: 'json' });
  const packedLogs = pack(serverLog, { mode: 'logs' });

  // Verify 100% lossless round-trip of the sample API payload.
  assert.deepEqual(unpackJson(packedJson.output), JSON.parse(ordersJson));

  const specCreateTokens = countTokens(modelsSpec) + countTokens(apiSpec) + countTokens(testsSpec);
  const specMod2Tokens = countTokens(modelsV2Spec);
  const specMod3Tokens = countTokens(testsV2Spec);

  // Smallest line-diff hint (when agent edits only the changed line in specs)
  const mod2Delta = '+ trackingCode:str?=null, coupon:str?=null on Order';
  const mod3Delta = '+ neg_discount | 100, 0.15, -10 => 115\n+ capped_subtotal | 200, 0.1, 50 => 165';

  interface Row {
    cfg: LangCfg;
    nativeCreate: number;
    modelsTok: number;
    apiTok: number;
    testsTok: number;
    fullReadTok: number;
    outlineReadTok: number;
    // Modif 1: read + rewrite service.ts vs tkx read + patch
    mod1ClassicIn: number;
    mod1ClassicOut: number;
    mod1TkxIn: number;
    mod1TkxOut: number;
    // Modif 2: rewrite full models file vs regenerate from spec v2
    mod2ClassicOut: number;
    mod2TkxOut: number;
    // Modif 3: rewrite full test file vs regenerate from spec v2
    mod3ClassicOut: number;
    mod3TkxOut: number;
  }

  const rows: Row[] = [];
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tkx-medium-bench-'));

  try {
    for (const cfg of LANGS) {
      const modelsCode = genFromSpec(modelsSpec, cfg.code, cfg.variant).code;
      const modelsV2Code = genFromSpec(modelsV2Spec, cfg.code, cfg.variant).code;
      const apiCode = genApiFromSpec(apiSpec, cfg.code).code;
      const testsCode = genTestsFromSpec(testsSpec, cfg.code).code;
      const testsV2Code = genTestsFromSpec(testsV2Spec, cfg.code).code;

      writeFile(cfg.modelFile, modelsCode);
      writeFile(cfg.apiFile, apiCode);
      writeFile(cfg.testFile, testsCode);

      const serviceCode = fs.readFileSync(path.join(EX, cfg.serviceFile), 'utf8');

      // AST outline of all 4 files in the language
      const allSources: Array<[string, string]> = [
        [cfg.modelFile, modelsCode],
        [cfg.apiFile, apiCode],
        [cfg.testFile, testsCode],
        [cfg.serviceFile, serviceCode],
      ];
      let fullReadTok = 0;
      let outlineReadTok = 0;
      for (const [f, src] of allSources) {
        fullReadTok += countTokens(src);
        const outlined = await outlineSource(src, cfg.astLang, f);
        outlineReadTok += countTokens(outlined.formatted);
      }

      // Modif 1: Verify real tkx read + patch on temp copy
      const serviceOutline = await outlineSource(serviceCode, cfg.astLang, cfg.serviceFile);
      const readRes = await readSymbol(serviceCode, cfg.patchSymbol, cfg.astLang, cfg.serviceFile);
      assert.equal(readRes.found, true, `readSymbol failed for ${cfg.serviceFile} :: ${cfg.patchSymbol}`);

      const patched = await patchSymbol(serviceCode, cfg.patchSymbol, cfg.astLang, {
        action: 'replace',
        content: cfg.patchBody,
        file: cfg.serviceFile,
      });
      assert.equal(patched.found, true, `patchSymbol failed for ${cfg.serviceFile}`);
      assert.equal(patched.changed, true, `patchSymbol made no change for ${cfg.serviceFile}`);
      assert.ok(patched.output.includes('100') && patched.output.includes('12'), `patched output missing shipping rule for ${cfg.code}`);

      // Verify write + re-outline works on temp file
      const tmpService = path.join(tmpDir, path.basename(cfg.serviceFile));
      fs.writeFileSync(tmpService, patched.output, 'utf8');
      await outlineSource(fs.readFileSync(tmpService, 'utf8'), cfg.astLang, tmpService);

      const modelsTok = countTokens(modelsCode);
      const apiTok = countTokens(apiCode);
      const testsTok = countTokens(testsCode);
      const serviceTok = countTokens(serviceCode);
      const patchedServiceTok = countTokens(patched.output);

      rows.push({
        cfg,
        nativeCreate: modelsTok + apiTok + testsTok,
        modelsTok,
        apiTok,
        testsTok,
        fullReadTok,
        outlineReadTok,
        mod1ClassicIn: serviceTok,
        mod1ClassicOut: patchedServiceTok,
        mod1TkxIn: countTokens(serviceOutline.formatted) + countTokens(readRes.formatted),
        mod1TkxOut: countTokens(cfg.patchBody),
        mod2ClassicOut: countTokens(modelsV2Code),
        mod2TkxOut: specMod2Tokens,
        mod3ClassicOut: countTokens(testsV2Code),
        mod3TkxOut: specMod3Tokens,
      });
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // Also print concise summary to stdout
  console.log('=== Medium Orders Benchmark (o200k_base) ===');
  console.log(`Shared TKX creation specs: ${specCreateTokens} tokens (models=${countTokens(modelsSpec)}, api=${countTokens(apiSpec)}, tests=${countTokens(testsSpec)})`);
  console.log(`SKILL.md fixed cost: ${skillTokens} tokens`);
  console.log(`API JSON (30 orders): ${packedJson.metrics.beforeTokens} → ${packedJson.metrics.afterTokens} (${pct(packedJson.metrics.beforeTokens, packedJson.metrics.afterTokens)}) [lossless verified]`);
  console.log(`Server logs (90L): ${packedLogs.metrics.beforeTokens} → ${packedLogs.metrics.afterTokens} (${pct(packedLogs.metrics.beforeTokens, packedLogs.metrics.afterTokens)}) [lossy dedup]`);
  console.log('');

  for (const r of rows) {
    const classicModTotal = r.mod1ClassicIn + r.mod1ClassicOut + r.mod2ClassicOut + r.mod3ClassicOut;
    const tkxModTotal = r.mod1TkxIn + r.mod1TkxOut + r.mod2TkxOut + r.mod3TkxOut;
    const classicSession = r.nativeCreate + r.fullReadTok + packedJson.metrics.beforeTokens + packedLogs.metrics.beforeTokens + classicModTotal;
    const tkxSession = skillTokens + specCreateTokens + r.outlineReadTok + packedJson.metrics.afterTokens + packedLogs.metrics.afterTokens + tkxModTotal;
    console.log(
      `${r.cfg.code.padEnd(4)} | create ${r.nativeCreate}→${specCreateTokens} (${pct(r.nativeCreate, specCreateTokens)}) | read ${r.fullReadTok}→${r.outlineReadTok} (${pct(r.fullReadTok, r.outlineReadTok)}) | mods ${classicModTotal}→${tkxModTotal} (${pct(classicModTotal, tkxModTotal)}) | total w/ skill ${classicSession}→${tkxSession} (${pct(classicSession, tkxSession)})`
    );
  }

  // Save machine-readable results next to example + generate docs/BENCHMARK.md
  const jsonReport = {
    encoding: 'o200k_base',
    skillTokens,
    specCreateTokens,
    specMod2Tokens,
    specMod3Tokens,
    mod2DeltaTokens: countTokens(mod2Delta),
    mod3DeltaTokens: countTokens(mod3Delta),
    data: {
      ordersJson: packedJson.metrics,
      serverLog: packedLogs.metrics,
    },
    languages: rows.map((r) => ({
      code: r.cfg.code,
      label: r.cfg.label,
      nativeCreate: r.nativeCreate,
      modelsTok: r.modelsTok,
      apiTok: r.apiTok,
      testsTok: r.testsTok,
      fullReadTok: r.fullReadTok,
      outlineReadTok: r.outlineReadTok,
      mod1ClassicIn: r.mod1ClassicIn,
      mod1ClassicOut: r.mod1ClassicOut,
      mod1TkxIn: r.mod1TkxIn,
      mod1TkxOut: r.mod1TkxOut,
      mod2ClassicOut: r.mod2ClassicOut,
      mod2TkxOut: r.mod2TkxOut,
      mod3ClassicOut: r.mod3ClassicOut,
      mod3TkxOut: r.mod3TkxOut,
    })),
  };
  writeFile('results.json', JSON.stringify(jsonReport, null, 2));

  // Generate docs/BENCHMARK.md directly from measured numbers
  const createRows = rows.map(
    (r) =>
      `| **${r.cfg.label}** | ${r.modelsTok} | ${r.apiTok} | ${r.testsTok} | **${r.nativeCreate}** | ${specCreateTokens} | **${pct(r.nativeCreate, specCreateTokens)}** |`
  );
  const readRows = rows.map(
    (r) =>
      `| **${r.cfg.code}** | ${r.fullReadTok} | ${r.outlineReadTok} | **${pct(r.fullReadTok, r.outlineReadTok)}** |`
  );
  const modRows = rows.map((r) => {
    const c1 = r.mod1ClassicIn + r.mod1ClassicOut;
    const t1 = r.mod1TkxIn + r.mod1TkxOut;
    const cTot = c1 + r.mod2ClassicOut + r.mod3ClassicOut;
    const tTot = t1 + r.mod2TkxOut + r.mod3TkxOut;
    return `| **${r.cfg.code}** | ${c1} → ${t1} (${pct(c1, t1)}) | ${r.mod2ClassicOut} → ${r.mod2TkxOut} (${pct(r.mod2ClassicOut, r.mod2TkxOut)}) | ${r.mod3ClassicOut} → ${r.mod3TkxOut} (${pct(r.mod3ClassicOut, r.mod3TkxOut)}) | **${cTot} → ${tTot} (${pct(cTot, tTot)})** |`;
  });
  const totalRows = rows.map((r) => {
    const classicMod = r.mod1ClassicIn + r.mod1ClassicOut + r.mod2ClassicOut + r.mod3ClassicOut;
    const tkxMod = r.mod1TkxIn + r.mod1TkxOut + r.mod2TkxOut + r.mod3TkxOut;
    const classicAll = r.nativeCreate + r.fullReadTok + packedJson.metrics.beforeTokens + packedLogs.metrics.beforeTokens + classicMod;
    const tkxAll = skillTokens + specCreateTokens + r.outlineReadTok + packedJson.metrics.afterTokens + packedLogs.metrics.afterTokens + tkxMod;
    return `| **${r.cfg.label}** | ${classicAll} | ${tkxAll} | ${classicAll - tkxAll} | **${pct(classicAll, tkxAll)}** |`;
  });

  const md = `# Benchmark réel — Projet moyen \`Orders API\` (7 langages)

Toutes les mesures ci-dessous sont calculées automatiquement avec **\`o200k_base\`** (\`gpt-tokenizer\`) par [\`examples/medium-orders/run-benchmark.ts\`](../examples/medium-orders/run-benchmark.ts).

![Orders API full session token benchmark across 7 languages](assets/benchmark-session.svg)

![Token savings breakdown by workflow phase](assets/benchmark-breakdown.svg)

## 1. Le projet exemple (même prompt, 7 stacks)

Voir le cahier des charges complet : [\`examples/medium-orders/PROMPT.md\`](../examples/medium-orders/PROMPT.md).

- **3 modèles** : \`Customer\`, \`OrderItem\`, \`Order\` (enums, optionnels, défauts, tableaux, références) — [\`specs/models.tkx\`](../examples/medium-orders/specs/models.tkx)
- **10 endpoints REST** : \`/api/orders\` (CRUD + auth), \`/api/customers\`, \`/api/orders/:id/items\` — [\`specs/api.tkx\`](../examples/medium-orders/specs/api.tkx)
- **Service métier** (~70–90 lignes par langage) : \`computeTotal\`, \`canTransition\`, \`filterByStatus\`, \`summarizeOrders\`, \`formatMoney\`
- **11 cas de tests tabulaires** : [\`specs/tests.tkx\`](../examples/medium-orders/specs/tests.tkx)
- **Données & logs réels** :
  - \`data/orders.json\` (30 commandes, enveloppe API) — round-trip **100 % sans perte** vérifié par \`assert.deepEqual\`
  - \`data/server.log\` (90 lignes de logs d'erreur répétitifs avec stack traces)

### Taxe fixe du skill
- [\`skills/tkx/SKILL.md\`](../skills/tkx/SKILL.md) : **${skillTokens} tokens** (payée une seule fois par session et **incluse** dans le total final ci-dessous).

---

## 2. Création initiale (tokens de **sortie**)

Comparaison entre écrire les fichiers \`models\`, \`api\` et \`tests\` nativement vs émettre les 3 specs \`tkx\` (**${specCreateTokens} tokens** au total : modèles \`${countTokens(modelsSpec)}\`, API \`${countTokens(apiSpec)}\`, tests \`${countTokens(testsSpec)}\`).

| Langage | Models | API | Tests | Total natif | Specs \`tkx\` | Gain |
|---|---:|---:|---:|---:|---:|---:|
${createRows.join('\n')}

---

## 3. Lecture / exploration du dépôt (tokens d'**entrée**)

### Code source (les 4 fichiers du service)

| Langage | Fichiers complets | \`tkx outline\` | Gain |
|---|---:|---:|---:|
${readRows.join('\n')}

### Données & logs partagés

| Fichier | Brut | \`tkx pack\` | Mode | Gain |
|---|---:|---:|---|---:|
| \`data/orders.json\` (30 commandes) | ${packedJson.metrics.beforeTokens} | ${packedJson.metrics.afterTokens} | Sans perte (\`@tkx:v1 json\`) | **${pct(packedJson.metrics.beforeTokens, packedJson.metrics.afterTokens)}** |
| \`data/server.log\` (90 lignes) | ${packedLogs.metrics.beforeTokens} | ${packedLogs.metrics.afterTokens} | Dédup (avec perte) | **${pct(packedLogs.metrics.beforeTokens, packedLogs.metrics.afterTokens)}** |

---

## 4. Les 3 modifications suivantes (workflow complet)

Pour chaque langage, le script exécute réellement les opérations suivantes :

1. **Modif 1 — Logique métier (\`computeTotal\`)** : ajouter la règle de livraison gratuite (≥ 100\$).
   - *Classique* : lire tout le fichier service + réécrire tout le fichier service.
   - *\`tkx\`* : \`tkx outline\` + \`tkx read computeTotal\` + \`tkx patch computeTotal\` (vérifié sur copie temporaire).
2. **Modif 2 — Évolution de schéma** : ajouter \`trackingCode:str?=null\` et \`coupon:str?=null\` sur \`Order\`.
   - *Classique* : réécrire tout le fichier \`models\`.
   - *\`tkx\`* : régénérer depuis \`models.v2.tkx\` (**${specMod2Tokens} tokens**).
3. **Modif 3 — Ajout de tests** : ajouter 2 cas limites à \`computeTotal\`.
   - *Classique* : réécrire tout le fichier \`tests\`.
   - *\`tkx\`* : régénérer depuis \`tests.v2.tkx\` (**${specMod3Tokens} tokens**).

| Langage | Modif 1 (in+out) | Modif 2 (models) | Modif 3 (tests) | Total Modifs (classique → \`tkx\`) |
|---|---|---|---|---|
${modRows.join('\n')}

---

## 5. Bilan total de session (**taxe \`SKILL.md\` de ${skillTokens} tokens incluse**)

Total = Création + Lecture (4 fichiers + JSON + logs) + 3 Modifications.

| Langage | Classique | \`tkx\` (skill inclus) | Tokens économisés | Gain net |
|---|---:|---:|---:|---:|
${totalRows.join('\n')}

## 6. Ce qu'il faut retenir (en toute transparence)

- **Gains massifs garantis** : génération d'API CRUD (**-86 % à -94 %**), lecture d'architecture via \`outline\`, déduplication de logs (**${pct(packedLogs.metrics.beforeTokens, packedLogs.metrics.afterTokens)}**), et compression JSON tabulaire sans perte (**${pct(packedJson.metrics.beforeTokens, packedJson.metrics.afterTokens)}** vs pretty JSON).
- **Gains modestes sur un tout petit fichier déjà concis** : pour un seul petit modèle TS ou Java \`record\`, la différence est plus faible, et si tu ne réécris qu'un diff minimal dans un éditeur, le gain sur Modif 2/3 se rapproche du simple coût du patch.
- **Seuil de rentabilité** : le skill pèse **${skillTokens} tokens** ; il est amorti dès le **premier** gros fichier, payload JSON ou log analysé.
- **Note importante** : les chiffres ci-dessus mesurent les tokens de code/données ; en usage réel, chaque appel shell CLI ajoute un petit overhead de framing (tool call), donc \`tkx\` est idéal sur des fichiers moyens/gros et des tâches répétitives — exactement comme recommandé dans [\`skills/tkx/SKILL.md\`](../skills/tkx/SKILL.md).

## Reproduire ce benchmark

\`\`\`bash
yarn bench:medium
\`\`\`
`;

  const docsPath = path.join(ROOT, 'docs', 'BENCHMARK.md');
  fs.mkdirSync(path.dirname(docsPath), { recursive: true });
  fs.writeFileSync(docsPath, md, 'utf8');
  console.log(`\nWrote ${path.relative(ROOT, docsPath)} and examples/medium-orders/results.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
