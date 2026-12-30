---
name: tkx
description: >-
  Reduce LLM input and output tokens with the `tkx` CLI. Activate when reading large JSON/API payloads,
  noisy logs, or large source files across the top 10 languages + Vue/React/Angular (TS/JS/TSX, Vue,
  Python, Java, C#, C/C++, Go, Rust, PHP, SQL), editing single symbols, verifying code with compact
  errors, or generating models, table-driven unit tests, and CRUD API routes.
---

# TKX: Quick Reference

Golden rule: **never read whole files, rewrite unchanged code, or hand-write verbose DTO/test/route boilerplate when `tkx` can handle it.**

## Commands

| Task | Command |
|---|---|
| Compress JSON / API payload (lossless) | `tkx pack data.json --stats` |
| Compress logs / test output (lossy dedup) | `tkx pack app.log --mode logs --limit 40` |
| Expand TKX table back to JSON | `tkx unpack packed.tkx` |
| AST skeleton of file, folder, or git changes | `tkx outline src/` (or `tkx outline --changed`) |
| Read 1+ symbol bodies in one pass | `tkx read src/orders.ts create list` |
| Edit one symbol (no context needed) | `tkx patch src/orders.ts OrderService.create --in new.ts` |
| Generate models/DTOs/DDL (11 targets) | `tkx gen model 'Order{id:int!,amt:num!}' --lang java` |
| Generate table-driven unit tests | `tkx gen test --lang go` (spec via stdin or file) |
| Generate CRUD API routes | `tkx gen api 'Order /api/orders CRUD auth' --lang py` |
| Compact 1-line-per-error check | `tkx check [file\|dir] [--limit 30] [--json]` |
| Measure real BPE savings (`o200k_base`) | `tkx bench <file>` |
| Full format details on demand | `tkx spec [table\|logs\|ast\|gen\|check]` |

## Compact Specs

**Tabular JSON (`@tkx:v1`)**
```text
@tkx:v1 table(2)[id,client,amt,status]
1,Ana Roy,120,Paid
2,Leo Cyr,80,Pending
```
Missing `~` · Null `null` · Empty `""` · Nested JSON. Envelope: `@tkx:v1 json` + `{"ok":true,"data":@t(2)[id,name]\n1,Ana\n2,Leo\n}`.

**Model (`gen model`)**: `Order{id:int!,client:str!,amt:num!,status:"Paid"|"Pending"="Pending",tags:str[],note:str?}` (variants: `--variant zod`, `--variant dataclass`).

**Tests (`gen test`)**
```text
add(a:int, b:int)->int
1, 2 => 3
neg | -5, 5 => 0
```

**API (`gen api`)**: `Order /api/orders CRUD auth` (or `[GET, GET/:id, POST]`).

## Workflows

- **Explore → Edit → Verify**: `tkx outline src/` (or `--changed`) → `tkx read <file> <sym1> [sym2]` → `tkx patch <file> <symbol>` → `tkx check`.
- **Scaffold**: emit compact specs → `tkx gen model|test|api --lang <x> --out <file>`.
