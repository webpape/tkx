---
name: tkx
description: >-
  Reduce LLM input and output tokens with the `tkx` CLI. Activate when reading large JSON/API payloads,
  noisy application/test logs, or large source files across the top 10 languages (TS/JS, Python, Java,
  C#, C/C++, Go, Rust, PHP, SQL), or when emitting repetitive tabular JSON data.
---

# TKX: Quick Reference

Golden rule: **never read whole files or raw noisy logs when `tkx` can show only the structure, rows, or target symbol.**

## Commands

| Task | Command |
|---|---|
| Compress JSON / API payload (lossless) | `tkx pack data.json --stats` |
| Compress logs / test output (lossy dedup) | `tkx pack app.log --mode logs --limit 40` |
| Expand TKX table back to JSON | `tkx unpack packed.tkx` |
| AST skeleton of file or folder | `tkx outline src/orders.ts` (or `tkx outline src/`) |
| Read one symbol body only | `tkx read src/orders.ts OrderService.create` |
| Measure real BPE savings (`o200k_base`) | `tkx bench <file>` |
| Full format details on demand | `tkx spec [table\|logs\|ast]` |

Supported AST languages: `ts`, `tsx`, `js`, `py`, `java`, `cs`, `c`, `cpp`, `go`, `rs`, `php`, `sql`.

## When to Use vs Skip

- **Use** for: JSON arrays of objects (≥5 rows), logs/stack traces (>40 lines), source files (>120 lines), exploring folders.
- **Skip** for: tiny files (<60 lines), one-off prose, single-line edits.

## Tabular Format (`@tkx:v1`)

Write dense rows instead of repeating JSON keys, then pipe to `tkx unpack`:

```text
@tkx:v1 table(2)[id,client,amt,status]
1,Ana Roy,120,Paid
2,Leo Cyr,80,Pending
```

Rules:
- Missing key: `~` · Null: `null` · Empty string: `""` · Nested object/array: JSON (`{"a":1}` or `[1,2]`).
- Quote a string only if it contains `,`, `"`, newline, leading/trailing spaces, starts with `{`/`[`, or equals `true`/`false`/`null`/`~`/a number.
- Embedded inside a JSON envelope: `@tkx:v1 json` then `{"ok":true,"data":@t(2)[id,name]\n1,Ana\n2,Leo\n}`.

## Code Exploration Workflow

1. Run `tkx outline src/` to see all signatures and line ranges (`L12-L48`).
2. Run `tkx read src/orders.ts OrderService.create` to load only the exact function you need.
3. Never dump entire large files into context unless you genuinely need every line.
