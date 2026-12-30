# Contributing to tkx

Thanks for your interest in contributing to **tkx**!

## Local Setup

```bash
git clone https://github.com/webpape/tkx.git
cd tkx
yarn install
yarn typecheck
yarn test
```

## Useful Scripts

- `yarn test` — Run all Vitest unit, AST, generator, and CLI tests
- `yarn typecheck` — Strict TypeScript check
- `yarn build` — Compile ESM output to `dist/`
- `yarn build:npm` — Build publishable `@webpape/tkx` package in `dist-npm/`
- `yarn bench` — Run quick `o200k_base` micro-benchmarks
- `yarn bench:medium` — Re-run the 7-language `Orders API` benchmark and regenerate charts

## Guidelines

1. **Always verify token savings with real BPE counts** (`o200k_base` via `gpt-tokenizer`), never character count alone.
2. **Keep `skills/tkx/SKILL.md` ultra-compact** (under ~850 tokens) so the fixed skill overhead stays negligible.
3. **Add tests** for any new language, route pattern, generator target, or pack/unpack edge case.
4. Keep PRs focused and run `yarn typecheck && yarn test && yarn build:npm` before submitting.

## Good First Issues

- Add `--format toon` compatibility mode to `tkx pack` / `tkx unpack`
- Add Kotlin and Swift extensions + AST outline support (`.wasm` grammars are already in `tree-sitter-wasms`)
- Add auto-indentation matching inside `tkx patch` (preserve tabs vs spaces of the replaced symbol)
- Add `tkx find <symbol>` for compact cross-file symbol lookup
- Add `tkx gen model` / `gen test` support for Kotlin and Swift
