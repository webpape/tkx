# tkx — Token eXpression

Universal **CLI + Agent Skill** to reduce LLM input and output tokens, inspired by the MTRX agent-first methodology.

## What it does

- **Lossless JSON compression (`pack` / `unpack`)**: turns repeated JSON object arrays into compact CSV-like `@tkx:v1` tables (and supports nested `@t(N)[...]` tables inside JSON API responses). Automatically falls back to minified JSON if packing doesn't save real `o200k_base` tokens.
- **Lossy log deduplication (`pack --mode logs`)**: strips ANSI codes, normalizes timestamps/UUIDs/hex/request IDs/durations, drops noisy vendor stack frames, and groups duplicates (`x42 ...`).
- **AST `outline`, `read` & `patch` (Top 10+ languages)**: powered by pure-WASM `web-tree-sitter` (zero native builds) for TypeScript/TSX, JavaScript, Python, Java, C#, C, C++, Go, Rust, PHP, plus SQL DDL outlining. Edit a single symbol without repeating surrounding file context.
- **Cross-language generators (`gen model|test|api`)**:
  - `gen model`: one compact schema → idiomatic code across 11 targets (`ts` / `--variant zod`, `js` JSDoc, `py` Pydantic / `--variant dataclass`, `java` record, `cs` sealed record, `go` struct, `rs` serde struct, `php` readonly class, `sql` DDL, `c` struct, `cpp` struct).
  - `gen test`: compact `args => expected` tables → Vitest, pytest, Go `t.Run`, PHPUnit, JUnit 5, xUnit, Rust, C/C++.
  - `gen api`: `Order /api/orders CRUD auth` → Express, FastAPI, Go `ServeMux`, Laravel, Spring, ASP.NET Minimal API, Axum.
- **Compact error bridge (`check`)**: runs native checkers (`tsc`, `node --check`, `ruff`/`py_compile`, `go vet`, `cargo check`, `php -l`, `cc`, `c++`, `javac`, `dotnet build`) and emits deduplicated 1-line-per-error output.
- **Real BPE benchmarks (`bench`)**: measures exact token counts with `gpt-tokenizer` (`o200k_base` / `cl100k_base`).
- **Agent Skill (`skills/tkx/SKILL.md`)**: ultra-compact guide installable via `tkx skills install [dir]`.

## Real-world benchmark (`Orders API`, 7 languages, `o200k_base`)

Full methodology, generated projects, follow-up modifications, and `SKILL.md` overhead (759 tokens included):
- Report: [docs/BENCHMARK.md](docs/BENCHMARK.md)
- Shared prompt & fixtures: [examples/medium-orders/PROMPT.md](examples/medium-orders/PROMPT.md)

![Orders API full session token benchmark across 7 languages](docs/assets/benchmark-session.svg)

![Token savings breakdown by workflow phase](docs/assets/benchmark-breakdown.svg)

| Stack | Classic session | `tkx` session (skill included) | Net savings |
|---|---:|---:|---:|
| Go (ServeMux + `t.Run`) | 9 189 | 2 996 | **-67.4 %** |
| TypeScript (Express + Vitest) | 8 366 | 2 852 | **-65.9 %** |
| PHP 8.2+ (Laravel + PHPUnit) | 8 513 | 2 953 | **-65.3 %** |
| Rust (Axum + serde) | 8 200 | 2 949 | **-64.0 %** |
| Python (FastAPI + Pydantic + pytest) | 7 900 | 3 024 | **-61.7 %** |
| C# (.NET Minimal API + xUnit) | 7 511 | 2 934 | **-60.9 %** |
| Java 21 (Spring + JUnit 5) | 7 995 | 3 301 | **-58.7 %** |

## Quick start

```bash
yarn install
yarn test
yarn typecheck
yarn bench
yarn bench:medium
yarn bench:charts
```

### Usage examples

```bash
# Compress a JSON API response (lossless)
yarn tkx pack response.json --stats

# Restore standard JSON
yarn tkx unpack packed.tkx

# Deduplicate noisy application logs
yarn tkx pack app.log --mode logs --limit 30 --stats

# Inspect file or directory architecture without function bodies
yarn tkx outline src/ --stats

# Read only one symbol
yarn tkx read src/orders.ts OrderService.create

# Install the AI skill into another repo
yarn tkx skills install /path/to/repo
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
