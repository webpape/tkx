# tkx Launch Kit

Ready-to-paste copy and checklist to announce **`@webpape/tkx`**.

---

## Final 3 Manual Steps (Requires Your Accounts)

1. **Publish to npm** (not currently logged in locally):
   ```bash
   npm login
   yarn publish:npm
   ```
2. **GitHub repo polish** (`github.com/webpape/tkx`):
   - **About description**:
     `Universal CLI & Agent Skill that cuts LLM coding tokens by 60-96%. Cached AST outlines, surgical edits, JSON/log packing, and cross-language codegen.`
   - **Topics**:
     `llm`, `tokens`, `cli`, `agent-skill`, `tree-sitter`, `wasm`, `ai-coding`, `codegen`, `typescript`, `ast`
   - **Social preview** (Settings → General → Social preview): upload `docs/assets/social-preview.png` (or `social-preview.svg`)
   - **Create Release `v0.2.1`** from tag `v0.2.1` (notes below)
3. **Post** on the communities below (space them out across a day or two).

---

## GitHub Release `v0.2.1` Notes

```markdown
First public release of `@webpape/tkx`!

- **Lossless tabular JSON (`pack`/`unpack`)** with automatic `o200k_base` BPE guard
- **Lossy log deduplication (`pack --mode logs`)** with vendor stack frame trimming
- **Cached AST `outline`, `read`, `patch`** across 10+ languages + Vue 3 SFCs (`uses:` components), React HOCs, Angular (`@Component` + `.component.html`), Express, Vue Router, FastAPI, Laravel, and Pinia
- **Multi-symbol `read`** (`tkx read file.ts sym1 sym2`) and **`outline --changed`** (respects `.gitignore`)
- **Persistent local AST cache** (`~/.cache/tkx/outline-cache.json`, ~3x faster warm scans)
- **Cross-language codegen**: `gen model` (11 targets), `gen test` (10 targets), `gen api` (8 targets)
- **Compact error bridge**: `tkx check` (1 line per unique error)
- **Real BPE benchmarks**: 60-67% fewer tokens end-to-end across 7 languages (SKILL.md overhead included), and -95.8% on a 174-file production Vue 3 + Express + Supabase repo

Install: `npm install -g @webpape/tkx && tkx skills install --global`
```

---

## Show HN (Hacker News)

**Title:**
`Show HN: tkx – CLI and Agent Skill to cut LLM coding tokens (o200k_base benchmarked)`

**Text:**
```text
Hi HN,

I built tkx (https://github.com/webpape/tkx), a small zero-native-dependency CLI + Agent Skill that shrinks both what AI coding agents read and what they write.

It combines four pieces into one pure-WASM tool:
1. Lossless tabular JSON packing (pack/unpack) with an automatic o200k_base BPE fallback if packing does not save tokens, plus lossy log deduplication.
2. Cached tree-sitter AST outlines, multi-symbol reads, and surgical symbol-addressed patches across 10+ languages plus Vue 3 SFCs, React HOCs, and Angular.
3. Cross-language generators (gen model|test|api) from compact shared specs.
4. A 1-line-per-error bridge (check) over tsc, ruff, go vet, cargo check, php -l, etc.

Honest benchmarks (measured with gpt-tokenizer o200k_base, including the 789-token SKILL.md overhead):
- Medium "Orders API" project across 7 languages (creation + reading + JSON/logs + 3 follow-up edits): -58.7% to -67.1% total tokens
- Real 174-file Vue 3 + Express + Supabase repo (61,760 lines): 487,755 -> 20,557 tokens (-95.8%) for the structural map, 0.41s cold / 0.14s warm with local cache

Caveat: outline is intentionally lossy (it is the map, not the implementation), so agents still zoom into exact function bodies via `tkx read` before editing.

Repo & reproducible benchmarks: https://github.com/webpape/tkx
Install: npm i -g @webpape/tkx && tkx skills install --global
```

---

## Reddit (`r/LocalLLaMA`, `r/ClaudeAI`, `r/ChatGPTCoding`)

**Title:**
`I built tkx: a universal CLI + Agent Skill that cuts LLM coding tokens by 60-96% (real o200k_base benchmarks)`

**Body:**
```text
If your coding agent keeps burning context reading whole files, noisy logs, and repeating JSON keys, I built **tkx** to fix both input and output:

- **Input**: `tkx outline` (pure-WASM tree-sitter across 10+ languages + Vue/React/Angular, local cache ~3x faster), `tkx read file.ts sym1 sym2`, `tkx pack` (lossless tabular JSON + log deduplication)
- **Output**: `tkx patch` (edit a single symbol with zero surrounding context), `tkx gen model|test|api` (compact spec -> idiomatic code across TS/JS/Py/Java/C#/Go/Rust/PHP/SQL/C/C++)
- **Verify**: `tkx check` (1-line deduplicated errors from tsc, ruff, go vet, cargo check, php -l, etc.)

Real `o200k_base` numbers (including the 789-token `SKILL.md` overhead):
- Full-session benchmark across 7 languages: **-58.7% to -67.1%**
- Real 174-file Vue 3 + Express + Supabase repo: **487,755 -> 20,557 tokens (-95.8%)**, warm cache scan in **0.14s**

Also honest about limits: `outline` is the structural map (you still `tkx read` the exact functions you edit), and small files (<60 lines) should still be edited directly.

GitHub: https://github.com/webpape/tkx
Install: `npm i -g @webpape/tkx && tkx skills install --global` (supports Antigravity & Claude Code with `--claude`)
```

---

## Reddit (`r/vuejs`)

**Title:**
`Tested a new pure-WASM AST CLI (tkx) on a real 174-file Vue 3 + Pinia + Vue Router repo: 488k -> 20k tokens for the structural map`

**Body:**
```text
Sharing a small open-source tool I built for AI coding workflows: **tkx** (`@webpape/tkx`).

On a real 174-file Vue 3 + Express + Supabase codebase (77 `.vue` SFCs, 61k lines):
- `tkx outline .` compresses the repo map from **487,755 -> 20,557 tokens (-95.8%)**
- Handles `<template>` (including nested `<template v-if>`), lists child components (`uses:`), parses `<script setup lang="ts">` with exact line numbers
- Extracts **Pinia** `defineStore` getters/actions, **Vue Router** routes, and **Express** routes
- Local cache makes warm scans run in **0.14s**

Install: `npm i -g @webpape/tkx`
Repo: https://github.com/webpape/tkx
```

---

## X / Bluesky / LinkedIn (Short Post)

**English:**
> Built **tkx**: a universal CLI + Agent Skill that cuts LLM coding tokens by 60-96%.
>
> • 174-file Vue 3 + Express repo: 488k -> 20k tokens (-95.8%)
> • Warm AST cache: 0.41s -> 0.14s (~3x faster)
> • 7-language benchmark: -58.7% to -67.1% end-to-end (SKILL.md included)
> • Pure WASM, zero native builds
>
> `npm i -g @webpape/tkx`
> https://github.com/webpape/tkx

*(Attach `docs/assets/social-preview.png`!)*

**Français:**
> J'ai créé **tkx** : un CLI open-source + Skill IA pour réduire de 60 à 96 % les tokens lus et écrits par vos agents de code.
>
> • Vrai repo Vue 3 + Express (174 fichiers) : 488k -> 20k tokens (-95.8 %)
> • Cache AST local : 0.41 s -> 0.14 s (~3× plus rapide)
> • Benchmark 7 langages : -58.7 % à -67.1 % (taxe SKILL.md incluse)
> • 100 % WASM, zéro compilation native
>
> `npm i -g @webpape/tkx`
> https://github.com/webpape/tkx

---

## Awesome Lists PR Line

```markdown
- [tkx](https://github.com/webpape/tkx) - Universal pure-WASM CLI & Agent Skill to cut LLM coding tokens (60-96%) with cached tree-sitter outlines, surgical symbol edits, lossless JSON/log packing, and cross-language codegen.
```
