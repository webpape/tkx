---
name: tkx
description: >-
  Reduce LLM input and output tokens with the `tkx` CLI. Activate when reading large JSON/API payloads,
  noisy logs, or large source files across the top 10 languages (TS/JS, Python, Java, C#, C/C++, Go,
  Rust, PHP, SQL), editing single symbols without full-file rewrites, or generating repetitive models/DTOs.
---

# TKX: Quick Reference

Golden rule: **never read whole files, rewrite unchanged code, or hand-write verbose DTO/table boilerplate when `tkx` can handle it.**

## Commands

| Task | Command |
|---|---|
| Compress JSON / API payload (lossless) | `tkx pack data.json --stats` |
| Compress logs / test output (lossy dedup) | `tkx pack app.log --mode logs --limit 40` |
| Expand TKX table back to JSON | `tkx unpack packed.tkx` |
| AST skeleton of file or folder | `tkx outline src/orders.ts` (or `tkx outline src/`) |
| Read one symbol body only | `tkx read src/orders.ts OrderService.create` |
| Edit one symbol (no surrounding context) | `tkx patch src/orders.ts OrderService.create --in new.ts` |
| Generate models/DTOs/DDL (11 languages) | `tkx gen model 'Order{id:int!,amt:num!}' --lang java` |
| Measure real BPE savings (`o200k_base`) | `tkx bench <file>` |
| Full format details on demand | `tkx spec [table\|logs\|ast\|gen]` |

Supported AST/Gen languages: `ts`, `tsx`/`js`, `py`, `java`, `cs`, `c`, `cpp`, `go`, `rs`, `php`, `sql`.

## When to Use vs Skip

- **Use** for: JSON arrays (≥5 rows), logs (>40 lines), files (>120 lines), single-symbol edits, multi-field models/DTOs/SQL tables.
- **Skip** for: tiny files (<60 lines), one-off prose, single-line edits.

## Tabular Format (`@tkx:v1`)

```text
@tkx:v1 table(2)[id,client,amt,status]
1,Ana Roy,120,Paid
2,Leo Cyr,80,Pending
```

Missing: `~` · Null: `null` · Empty: `""` · Nested: JSON. Quote strings containing `,`, `"`, newline, edge spaces, `{`/`[`, or literals.
Envelope: `@tkx:v1 json` then `{"ok":true,"data":@t(2)[id,name]\n1,Ana\n2,Leo\n}`.

## Model Spec (`tkx gen model`)

```text
Order{id:int!,client:str!,amt:num!,status:"Paid"|"Pending"="Pending",tags:str[],note:str?}
```

Types: `int`, `long`, `num`, `str`, `bool`, `date`, `datetime`, `uuid`, `json`, `T[]`, `"A"|"B"`, `ModelRef`.
Variants: `--variant zod` (`ts`), `--variant dataclass` (`py`). Write directly with `--out <file>`.

## Workflows

- **Explore & edit**: `tkx outline src/` → `tkx read <file> <symbol>` → pipe new code into `tkx patch <file> <symbol>` (`--mode replace|before|after|delete`, `--dry-run`).
- **Generate**: emit a compact model spec once → run `tkx gen model --lang <x> --out <file>`.
