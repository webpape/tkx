# tkx: Cut LLM Coding Tokens by 60-96%

[![CI](https://github.com/webpape/tkx/actions/workflows/ci.yml/badge.svg)](https://github.com/webpape/tkx/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/@webpape/tkx.svg)](https://www.npmjs.com/package/@webpape/tkx)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Node >= 18](https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg)](package.json)

**The universal CLI + Agent Skill that shrinks both what AI agents *read* and what they *write*.**  
Lossless tabular JSON, log deduplication, cached AST outlines & surgical symbol edits across **10+ languages + Vue, React & Angular**, cross-language code generators (`model`, `test`, `api`), and 1-line compiler errors, measured with real `o200k_base` BPE tokens.

> **60-67% fewer tokens end-to-end** · **-95.8% on a 174-file production repo** · **~3× faster with local cache** · **Pure WASM, zero native builds**

Inspired by the [MTRX](https://github.com/webpape/mtrx) agent-first methodology.

## Install CLI & Agent Skill

### 1. Install the `tkx` CLI globally

```bash
npm install -g @webpape/tkx
```

<details>
<summary>Or install from source</summary>

```bash
git clone https://github.com/webpape/tkx.git
cd tkx
yarn install
yarn build
npm link
```

</details>

Verify that `tkx` is available from any folder:

```bash
tkx spec
```

### 2. Install the AI Skill (`SKILL.md`, ~789 tokens)

```bash
# Workspace install (Antigravity / .agents/skills/)
tkx skills install /path/to/your-project
# → /path/to/your-project/.agents/skills/tkx/SKILL.md

# Global install for Antigravity (all projects)
tkx skills install --global
# → ~/.gemini/config/skills/tkx/SKILL.md

# Claude Code (workspace or global)
tkx skills install /path/to/your-project --claude
# → /path/to/your-project/.claude/skills/tkx/SKILL.md
tkx skills install --global --claude
# → ~/.claude/skills/tkx/SKILL.md
```

*(Without `npm link`, prefix the commands with `yarn tkx` inside the `tkx` repo.)*

## What it does

- **Lossless JSON compression (`pack` / `unpack`)**: turns repeated JSON object arrays into compact CSV-like `@tkx:v1` tables (and supports nested `@t(N)[...]` tables inside JSON API responses). Automatically falls back to minified JSON if packing doesn't save real `o200k_base` tokens.
- **Lossy log deduplication (`pack --mode logs`)**: strips ANSI codes, normalizes timestamps/UUIDs/hex/request IDs/durations, drops noisy vendor stack frames, and groups duplicates (`x42 ...`).
- **AST `outline`, `read` & `patch` (Top 10+ languages + Vue / React / Angular)**: powered by pure-WASM `web-tree-sitter` (zero native builds) for TypeScript/TSX, JavaScript/JSX, Python, Java, C#, C, C++, Go, Rust, PHP, SQL DDL, **Vue 3 SFCs (`.vue`)**, **React (`memo`, `forwardRef`, `lazy`)**, **Angular (`@Component`/`@Injectable`/`.component.html`)**, plus **Express routes** and **Pinia stores**. Edit a single symbol without repeating surrounding file context.
- **Cross-language generators (`gen model|test|api`)**:
  - `gen model`: one compact schema → idiomatic code across 11 targets (`ts` / `--variant zod`, `js` JSDoc, `py` Pydantic / `--variant dataclass`, `java` record, `cs` sealed record, `go` struct, `rs` serde struct, `php` readonly class, `sql` DDL, `c` struct, `cpp` struct).
  - `gen test`: compact `args => expected` tables → Vitest, pytest, Go `t.Run`, PHPUnit, JUnit 5, xUnit, Rust, C/C++.
  - `gen api`: `Order /api/orders CRUD auth` → Express, FastAPI, Go `ServeMux`, Laravel, Spring, ASP.NET Minimal API, Axum.
- **Compact error bridge (`check`)**: runs native checkers (`tsc`, `node --check`, `ruff`/`py_compile`, `go vet`, `cargo check`, `php -l`, `cc`, `c++`, `javac`, `dotnet build`) and emits deduplicated 1-line-per-error output.
- **Real BPE benchmarks (`bench`)**: measures exact token counts with `gpt-tokenizer` (`o200k_base` / `cl100k_base`).
- **Persistent AST cache (`cache`)**: caches outlines and `o200k_base` source token counts in `~/.cache/tkx/outline-cache.json` (~3x faster warm scans on large repos).
- **Agent Skill (`skills/tkx/SKILL.md`)**: ultra-compact guide installable via `tkx skills install [dir] [--global] [--claude]`.

> Full internals, cache behavior, `.gitignore` rules, safety on existing code, and spec syntax: **[docs/GUIDE.md](docs/GUIDE.md)**.

## Real-world benchmark (`Orders API`, 7 languages, `o200k_base`)

Full methodology, generated projects, follow-up modifications, and `SKILL.md` overhead (789 tokens included):
- Report: [docs/BENCHMARK.md](docs/BENCHMARK.md)
- Shared prompt & fixtures: [examples/medium-orders/PROMPT.md](examples/medium-orders/PROMPT.md)

![Orders API full session token benchmark across 7 languages](docs/assets/benchmark-session.svg)

![Token savings breakdown by workflow phase](docs/assets/benchmark-breakdown.svg)

| Stack | Classic session | `tkx` session (skill included) | Net savings |
|---|---:|---:|---:|
| Go (ServeMux + `t.Run`) | 9 189 | 3 026 | **-67.1 %** |
| PHP 8.2+ (Laravel + PHPUnit) | 8 513 | 2 986 | **-64.9 %** |
| TypeScript (Express + Vitest) | 8 366 | 2 988 | **-64.3 %** |
| Rust (Axum + serde) | 8 200 | 2 979 | **-63.7 %** |
| C# (.NET Minimal API + xUnit) | 7 511 | 2 929 | **-61.0 %** |
| Python (FastAPI + Pydantic + pytest) | 7 900 | 3 117 | **-60.5 %** |
| Java 21 (Spring + JUnit 5) | 7 995 | 3 304 | **-58.7 %** |

*Real-world full-stack Vue 3 + Express + Supabase test (`174 files`, `61 760 lines`)*: **487 755 → 20 557 tokens (-95.8 %)** including `.vue` SFCs (`uses:` components), 27 Express routes, Pinia stores, and Vue Router routes.

## Development & Verification

```bash
yarn test
yarn typecheck
yarn bench
yarn bench:medium
yarn bench:charts
```

### Usage examples

```bash
# Compress a JSON API response (lossless) & restore it
tkx pack response.json --stats
tkx unpack packed.tkx

# Deduplicate noisy application logs (lossy)
tkx pack app.log --mode logs --limit 30 --stats

# Inspect file, folder, or only git-changed files (respects .gitignore, cached locally)
tkx outline src/ --stats
tkx outline src/ --no-cache      # bypass persistent AST cache
tkx outline --changed
tkx cache stats   # or: tkx cache clear

# Read 1+ symbols in a single parse pass & patch without surrounding context
tkx read src/orders.ts OrderService.create OrderService.list
tkx patch src/orders.ts OrderService.create --in new-method.ts --dry-run --stats

# Generate models / DTOs / DDL (11 targets: ts, js, py, java, cs, go, rs, php, sql, c, cpp)
tkx gen model 'Order{id:int!,client:str!,amt:num!,status:"Paid"|"Pending"="Pending"}' --lang php --stats
tkx gen model 'Order{id:int!,client:str!,amt:num!}' --lang ts --variant zod

# Generate table-driven unit tests & CRUD API routes
tkx gen test specs/tests.tkx --lang go --stats
tkx gen api 'Order /api/orders CRUD auth' --lang py --stats

# Compact 1-line-per-error check (auto-detects tsc, ruff, go vet, cargo check, php -l, ...)
tkx check . --stats
```

## Tabular format (`@tkx:v1`)

```text
@tkx:v1 table(2)[id,client,amt,status]
1,Ana Roy,120,Paid
2,Leo Cyr,80,Pending
```

Embedded in a JSON envelope:

```text
@tkx:v1 json
{"ok":true,"total":2,"data":@t(2)[id,client,amt,status]
1,Ana Roy,120,Paid
2,Leo Cyr,80,Pending
}
```
