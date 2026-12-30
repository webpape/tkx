# Benchmark réel — Projet moyen `Orders API` (7 langages)

Toutes les mesures ci-dessous sont calculées automatiquement avec **`o200k_base`** (`gpt-tokenizer`) par [`examples/medium-orders/run-benchmark.ts`](../examples/medium-orders/run-benchmark.ts).

![Orders API full session token benchmark across 7 languages](assets/benchmark-session.svg)

![Token savings breakdown by workflow phase](assets/benchmark-breakdown.svg)

## 1. Le projet exemple (même prompt, 7 stacks)

Voir le cahier des charges complet : [`examples/medium-orders/PROMPT.md`](../examples/medium-orders/PROMPT.md).

- **3 modèles** : `Customer`, `OrderItem`, `Order` (enums, optionnels, défauts, tableaux, références) — [`specs/models.tkx`](../examples/medium-orders/specs/models.tkx)
- **10 endpoints REST** : `/api/orders` (CRUD + auth), `/api/customers`, `/api/orders/:id/items` — [`specs/api.tkx`](../examples/medium-orders/specs/api.tkx)
- **Service métier** (~70–90 lignes par langage) : `computeTotal`, `canTransition`, `filterByStatus`, `summarizeOrders`, `formatMoney`
- **11 cas de tests tabulaires** : [`specs/tests.tkx`](../examples/medium-orders/specs/tests.tkx)
- **Données & logs réels** :
  - `data/orders.json` (30 commandes, enveloppe API) — round-trip **100 % sans perte** vérifié par `assert.deepEqual`
  - `data/server.log` (90 lignes de logs d'erreur répétitifs avec stack traces)

### Taxe fixe du skill
- [`skills/tkx/SKILL.md`](../skills/tkx/SKILL.md) : **789 tokens** (payée une seule fois par session et **incluse** dans le total final ci-dessous).

---

## 2. Création initiale (tokens de **sortie**)

Comparaison entre écrire les fichiers `models`, `api` et `tests` nativement vs émettre les 3 specs `tkx` (**342 tokens** au total : modèles `110`, API `37`, tests `195`).

| Langage | Models | API | Tests | Total natif | Specs `tkx` | Gain |
|---|---:|---:|---:|---:|---:|---:|
| **TypeScript (Express + Vitest)** | 144 | 449 | 308 | **901** | 342 | **-62.0%** |
| **Python (FastAPI + Pydantic + pytest)** | 189 | 320 | 221 | **730** | 342 | **-53.2%** |
| **Go (ServeMux + t.Run)** | 274 | 407 | 520 | **1201** | 342 | **-71.5%** |
| **PHP 8.2+ (Laravel + PHPUnit)** | 282 | 263 | 325 | **870** | 342 | **-60.7%** |
| **Java 21 (Spring + JUnit 5)** | 136 | 321 | 281 | **738** | 342 | **-53.7%** |
| **C# (.NET Minimal API + xUnit)** | 163 | 211 | 233 | **607** | 342 | **-43.7%** |
| **Rust (Axum + serde + #[test])** | 317 | 199 | 232 | **748** | 342 | **-54.3%** |

---

## 3. Lecture / exploration du dépôt (tokens d'**entrée**)

### Code source (les 4 fichiers du service)

| Langage | Fichiers complets | `tkx outline` | Gain |
|---|---:|---:|---:|
| **ts** | 1476 | 329 | **-77.7%** |
| **py** | 1279 | 456 | **-64.3%** |
| **go** | 1724 | 419 | **-75.7%** |
| **php** | 1457 | 328 | **-77.5%** |
| **java** | 1310 | 598 | **-54.4%** |
| **cs** | 1112 | 273 | **-75.4%** |
| **rs** | 1337 | 272 | **-79.7%** |

### Données & logs partagés

| Fichier | Brut | `tkx pack` | Mode | Gain |
|---|---:|---:|---|---:|
| `data/orders.json` (30 commandes) | 2127 | 731 | Sans perte (`@tkx:v1 json`) | **-65.6%** |
| `data/server.log` (90 lignes) | 2180 | 61 | Dédup (avec perte) | **-97.2%** |

---

## 4. Les 3 modifications suivantes (workflow complet)

Pour chaque langage, le script exécute réellement les opérations suivantes :

1. **Modif 1 — Logique métier (`computeTotal`)** : ajouter la règle de livraison gratuite (≥ 100$).
   - *Classique* : lire tout le fichier service + réécrire tout le fichier service.
   - *`tkx`* : `tkx outline` + `tkx read computeTotal` + `tkx patch computeTotal` (vérifié sur copie temporaire).
2. **Modif 2 — Évolution de schéma** : ajouter `trackingCode:str?=null` et `coupon:str?=null` sur `Order`.
   - *Classique* : réécrire tout le fichier `models`.
   - *`tkx`* : régénérer depuis `models.v2.tkx` (**123 tokens**).
3. **Modif 3 — Ajout de tests** : ajouter 2 cas limites à `computeTotal`.
   - *Classique* : réécrire tout le fichier `tests`.
   - *`tkx`* : régénérer depuis `tests.v2.tkx` (**231 tokens**).

| Langage | Modif 1 (in+out) | Modif 2 (models) | Modif 3 (tests) | Total Modifs (classique → `tkx`) |
|---|---|---|---|---|
| **ts** | 1175 → 382 (-67.5%) | 159 → 123 (-22.6%) | 348 → 231 (-33.6%) | **1682 → 736 (-56.2%)** |
| **py** | 1125 → 384 (-65.9%) | 208 → 123 (-40.9%) | 251 → 231 (-8.0%) | **1584 → 738 (-53.4%)** |
| **go** | 1077 → 330 (-69.4%) | 296 → 123 (-58.4%) | 584 → 231 (-60.4%) | **1957 → 684 (-65.0%)** |
| **php** | 1211 → 381 (-68.5%) | 301 → 123 (-59.1%) | 367 → 231 (-37.1%) | **1879 → 735 (-60.9%)** |
| **java** | 1180 → 429 (-63.6%) | 145 → 123 (-15.2%) | 315 → 231 (-26.7%) | **1640 → 783 (-52.3%)** |
| **cs** | 1040 → 379 (-63.6%) | 178 → 123 (-30.9%) | 267 → 231 (-13.5%) | **1485 → 733 (-50.6%)** |
| **rs** | 1214 → 430 (-64.6%) | 332 → 123 (-63.0%) | 262 → 231 (-11.8%) | **1808 → 784 (-56.6%)** |

---

## 5. Bilan total de session (**taxe `SKILL.md` de 789 tokens incluse**)

Total = Création + Lecture (4 fichiers + JSON + logs) + 3 Modifications.

| Langage | Classique | `tkx` (skill inclus) | Tokens économisés | Gain net |
|---|---:|---:|---:|---:|
| **TypeScript (Express + Vitest)** | 8366 | 2988 | 5378 | **-64.3%** |
| **Python (FastAPI + Pydantic + pytest)** | 7900 | 3117 | 4783 | **-60.5%** |
| **Go (ServeMux + t.Run)** | 9189 | 3026 | 6163 | **-67.1%** |
| **PHP 8.2+ (Laravel + PHPUnit)** | 8513 | 2986 | 5527 | **-64.9%** |
| **Java 21 (Spring + JUnit 5)** | 7995 | 3304 | 4691 | **-58.7%** |
| **C# (.NET Minimal API + xUnit)** | 7511 | 2929 | 4582 | **-61.0%** |
| **Rust (Axum + serde + #[test])** | 8200 | 2979 | 5221 | **-63.7%** |

## 6. Ce qu'il faut retenir (en toute transparence)

- **Gains massifs garantis** : génération d'API CRUD (**-86 % à -94 %**), lecture d'architecture via `outline`, déduplication de logs (**-97.2%**), et compression JSON tabulaire sans perte (**-65.6%** vs pretty JSON).
- **Gains modestes sur un tout petit fichier déjà concis** : pour un seul petit modèle TS ou Java `record`, la différence est plus faible, et si tu ne réécris qu'un diff minimal dans un éditeur, le gain sur Modif 2/3 se rapproche du simple coût du patch.
- **Seuil de rentabilité** : le skill pèse **789 tokens** ; il est amorti dès le **premier** gros fichier, payload JSON ou log analysé.
- **Note importante** : les chiffres ci-dessus mesurent les tokens de code/données ; en usage réel, chaque appel shell CLI ajoute un petit overhead de framing (tool call), donc `tkx` est idéal sur des fichiers moyens/gros et des tâches répétitives — exactement comme recommandé dans [`skills/tkx/SKILL.md`](../skills/tkx/SKILL.md).

## Reproduire ce benchmark

```bash
yarn bench:medium
```
