# TKX Complete Guide

How `tkx` works under the hood, when to use each command, cache behavior, safety guarantees on existing codebases, and complete spec syntax.

---

## 1. Lossless vs Lossy (Know What Each Command Sees)

| Command | Lossless? | What it does |
|---|---|---|
| `tkx pack` (JSON / table) | **Yes (100% data)** | Converts repeated JSON object arrays to `@tkx:v1` tables (and nested `@t(N)[...]` blocks inside JSON envelopes). Automatically falls back to minified JSON when packing does not save real `o200k_base` tokens (unless `--force` or `--mode table`). *Note: JSON whitespace is normalized on `unpack`.* |
| `tkx pack --mode logs` | No (lossy) | Strips ANSI codes, normalizes timestamps, UUIDs, hex addresses, request IDs, long numbers, and durations, drops vendor stack frames by default (`--keep-vendor` to retain), and groups duplicates (`xN`). Cannot be unpacked. |
| `tkx outline` | No (lossy map) | Extracts structure only: imports, types, classes, functions, signatures (capped at 90 chars), line ranges, routes, Pinia stores, React HOCs, Angular decorators, and Vue `<template>` child components. **Does not include function bodies, internal `if` logic, CSS rules, or full HTML markup.** |
| `tkx read` | **Yes (exact lines)** | Returns the exact source lines (with line numbers) for 1 or more named symbols in a single AST parse pass. |
| `tkx patch` | **Yes (rest of file)** | Splices only the target symbol's line range; every other line is untouched byte-for-byte. |
| `tkx check` | Compact diagnostics | Runs native compilers/linters and deduplicates errors into 1 line per unique diagnostic. |

**Recommended agent workflow on real repos:**
1. Run `tkx outline .` (or `tkx outline --changed`) to get the structural map.
2. Run `tkx read <file> <sym1> [sym2 ...]` to inspect exact logic before changing anything.
3. Run `tkx patch <file> <symbol> --dry-run` (then without `--dry-run`) to apply surgical edits.
4. Run `tkx check` to verify with compact errors.

---

## 2. How the Persistent AST Cache Works

`tkx outline` caches parsed outlines and `o200k_base` source token counts locally so repeated scans on large repositories stay instant.

- **Location**: `~/.cache/tkx/outline-cache.json` (respects `$XDG_CACHE_HOME`).
- **Key**: absolute file path.
- **Automatic invalidation**: an entry is reused only when **all** of these match:
  - file `mtimeMs` (modification time)
  - file `size` (bytes)
  - detected `language`
  - `tkx` cache schema version (currently `v0.2.1` — upgrading `tkx` invalidates stale outlines automatically)
- **Token caching**: source token count (`o200k_base`) and character count are stored per file, so `tkx outline . --stats` does not re-read or re-tokenize unchanged files. *(When `--encoding cl100k_base` is requested, tokens are computed live.)*
- **Cap & safety**: LRU-evicted at **2,000 entries** (based on last access time). If the cache file is corrupted or the directory is read-only, `tkx` silently falls back to live parsing without failing.
- **Commands & flags**:
  - `tkx outline src/ --stats` — reports `X cached` on stderr when cache hits occur.
  - `tkx outline src/ --no-cache` — bypasses the cache for this run.
  - `tkx cache stats [--json]` — shows entry count, disk size, schema version, and path.
  - `tkx cache clear [--json]` — removes the cache file.

**Measured speedup (`revetudesign`, 174 files / 61,761 lines):**
- Cold (`0 cached`): `0.41s` wall (`0.55s` user CPU)
- Warm (`174 cached`): **`0.14s` wall (`0.13s` user CPU)** — ~3x faster wall time, ~4.2x less CPU, `292.3 KB` on disk.

---

## 3. File Discovery, `.gitignore`, and `--max-files`

When scanning a directory with `tkx outline <dir>`:
- Inside a Git repository, `tkx` runs `git ls-files --cached --others --exclude-standard -- <dir>`, which respects **root and nested `.gitignore` rules** with zero custom glob bugs.
- Outside Git, it falls back to a directory walk skipping `node_modules`, `.git`, `dist`, `build`, `out`, `target`, `vendor`, `.venv`, `venv`, `__pycache__`, and `.next`.
- Default cap: **500 files** (override with `--max-files N`).
- `tkx outline --changed` scans only modified (`git diff --name-only HEAD`) and untracked non-ignored files (`git ls-files --others --exclude-standard`).

---

## 4. Safety on Existing Codebases

- **Read-only commands** (`outline`, `read`, `pack`, `unpack`, `check`, `bench`, `spec`, `cache stats`) never modify source files.
- **`tkx patch`**:
  - Preserves original line endings (`\n` vs `\r\n`) and trailing newline state.
  - Leaves every line outside the matched symbol untouched (indentation, tabs/spaces, quotes, blank lines, and doc comments placed above the symbol).
  - *Exception*: Python `@decorator` lines and TypeScript/JS `export` statements are part of the outer symbol range.
  - Inserts the replacement text **verbatim** (it does not auto-indent or run Prettier/gofmt/Black/rustfmt). Always pass matching indentation or run your formatter afterward.
  - Always preview safely with `--dry-run` before writing.
  - If a symbol is missing or ambiguous, `tkx` exits with code `1` and lists candidates instead of guessing.
- **`tkx gen --out <file>`**:
  - Writes to stdout by default.
  - Passing `--out <file>` **overwrites** the target file. Use it for new files or files owned by a `.tkx` spec; use `tkx patch` on hand-customized files.

---

## 5. Framework & Language Detection (AST)

Pure-WASM `web-tree-sitter` (no native compilation) + dedicated lightweight scanners:

| Language / Framework | Extensions | Special Outline Detection |
|---|---|---|
| TypeScript / TSX / JS / JSX | `.ts`, `.mts`, `.cts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs` | Exported arrow functions, **React HOCs** (`memo`, `forwardRef`, `lazy`), **Pinia** `defineStore` (+ getters/actions), **Express** routes (`app.get(...)`), **Vue Router** routes (`createRouter` / `const routes = [...]`), **Angular** decorators (`@Component`, `@Injectable`, `@Directive`, `@Pipe`, `@NgModule`) |
| Vue 3 SFC | `.vue` | `<template>` (with child components `uses:`), `<script>` / `<script setup lang="ts">` parsed with exact line offsets, `<style scoped>` |
| Angular templates | `.component.html` | Component tags (`<app-*>`, `<mat-*>`, etc.), control-flow block count (`@if`/`@for`/`@switch`/`@defer`), event bindings `(click)` |
| Python | `.py`, `.pyi` | Classes, methods, decorated defs, **FastAPI** routes (`@router.get("/...")`) |
| PHP | `.php` | Classes, traits, methods, **Laravel** routes (`Route::get('/...', ...)`) |
| Java / C# | `.java`, `.cs` | Classes, records, interfaces, enums, methods (including **C# 10+ file-scoped namespaces**) |
| Go | `.go` | Multi-import blocks, structs, interfaces, receiver methods (`Order.Label`) |
| Rust | `.rs` | Structs, enums, traits, `impl` blocks, functions |
| C / C++ | `.c`, `.h`, `.cpp`, `.cc`, `.cxx`, `.hpp`, `.hh`, `.hxx` | Structs, classes, function definitions, `#include` summaries |
| SQL | `.sql` | `CREATE TABLE`, `VIEW`, `INDEX`, `FUNCTION`, `PROCEDURE`, `TRIGGER`, `TYPE`, `SCHEMA` |

---

## 6. Compact Specs Reference

### Tabular JSON (`@tkx:v1`)
```text
@tkx:v1 table(2)[id,client,amt,status]
1,Ana Roy,120,Paid
2,Leo Cyr,80,Pending
```
- Embedded inside JSON: `@tkx:v1 json` then `{"ok":true,"data":@t(2)[id,name]\n1,Ana\n2,Leo\n}`.
- `~` = omitted key · `null` = null · `""` = empty string · nested objects/arrays = JSON.
- Quote strings containing `,`, `"`, newlines, leading/trailing spaces, starting with `{`/`[`, or matching `true`/`false`/`null`/`~`/a number.
- Top-level row count `(N)` may be omitted when hand-written by an LLM (`@tkx:v1 table[id,name]`).

### Models (`tkx gen model`)
```text
Order{id:int!,client:str!,amt:num!,status:"Paid"|"Pending"="Pending",tags:str[]=[],note:str?=null}
```
- Primitives: `int`, `long`, `num`, `str`, `bool`, `date`, `datetime`, `uuid`, `json`.
- Modifiers: `?` optional, `!` required, `T[]` array, `"A"|"B"` enum, `OtherModel` ref, `=value` default.
- Targets: `ts` (`--variant zod`), `js`, `py` (`--variant dataclass`), `java`, `cs`, `go`, `rs`, `php`, `sql`, `c`, `cpp`.

### Table-Driven Tests (`tkx gen test`)
```text
add(a:int, b:int)->int
pos | 1, 2 => 3
neg | -5, 5 => 0
```
- Targets: `ts`/`js` (Vitest), `py` (pytest), `go` (`t.Run`), `php` (PHPUnit), `java` (JUnit 5), `cs` (xUnit), `rs`, `c`, `cpp`.

### CRUD API Routes (`tkx gen api`)
```text
Order /api/orders CRUD auth
Invoice /api/invoices [GET, GET/:id, POST]
```
- `CRUD` expands to `GET, GET/:id, POST, PATCH/:id, DELETE/:id`.
- Targets: `ts`/`js` (Express), `py` (FastAPI), `go` (`net/http` `ServeMux`), `php` (Laravel), `java` (Spring), `cs` (ASP.NET Minimal API), `rs` (Axum).

### Compact Check (`tkx check`)
Auto-detects project/file checker: `tsc`, `node --check`, `ruff` / `py_compile`, `go vet`, `cargo check`, `php -l` / `phpstan`, `cc`, `c++`, `javac`, `dotnet build`.
- Flags: `--lang <l>`, `--limit N` (default `30`), `--stats`, `--json`.
- Exit codes: `0` clean · `1` errors found · `2` checker unavailable / undetected language.

---

## 7. Known Limitations

- `tkx outline` omits internal function logic, full template markup, and CSS/SCSS rules (by design — zoom in with `tkx read`).
- `tkx patch` targets named AST symbols only (not arbitrary line ranges or anonymous callbacks inside expressions).
- Framework route detection covers common top-level patterns (Express, Vue Router, FastAPI, Laravel); dynamic wrappers or custom abstractions may not be extracted automatically.
- `tkx gen` uses clean opinionated templates and is meant for new files or spec-owned files.
