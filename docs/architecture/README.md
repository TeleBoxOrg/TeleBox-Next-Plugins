# TeleBox Plugins — Architecture Map (`TeleBox-Next-Plugins`)

Last updated: 2026-12-31 · Branch: `refactor/arch-governance`

## Repository role

This repository is the **catalog and source of record** for TeleBox Next plugins. Core repo: `TeleBoxOrg/TeleBox-Next` (baseline `b6a994e`).

- `plugins.json`: the single source of truth for the published catalog: `{ "<name>": { "url": "<canonical raw URL>", "desc": "<中文描述>" } }`. URL shape is canonical:
  `https://github.com/TeleBoxOrg/TeleBox-Next-Plugins/blob/main/<name>/<name>.ts?raw=true`.
- Layout: one directory per plugin `<name>/<name>.ts`. TPM downloads only that single raw `.ts` file and drops it into `<cwd>/plugins/<name>.ts`.
- `README.md`: generated plugin list between `## 可用插件列表` and `## 技术栈` — must match `plugins.json` (sorted with zh-CN localeCompare, `- `name` - desc  ` lines).
- `scripts/`: automation (`commit-summary.js`, `update-template.js`, `test-gemini.js`) — identical copies in both plugin repos.
- Unlisted directories (not in `plugins.json`, must be explicitly allowlisted by validators):
  - `outdated/` — legacy plugins (`gemini`, `gpt`, `q`), not installable via catalog; `outdated/*` still contains gramjs `telegram` imports (dead code, deletion pending product decision).
  - `sanitizeFileName/` — shared helper file, unlisted, zero static importers in either edition.
  - Classic only: `codeInterceptor/` — unlisted teleproto plugin (kept for existing direct users).

## Runtime contract (hard constraints)

1. **Single-file distribution**: the raw URL points to exactly one `.ts` file. Plugins must never import sibling modules (`./foo`, `../x`) or unlisted local helpers. Bundled/minified single files are not the convention; runtime-side extra assets are unpacked by the plugin itself (see `quote.ts` writing `plugins/quote/generate.js` + `vendor/` assets and version-gating via `QUOTE_PLUGIN_VERSION`).
2. **Runtime dependency policy**: npm packages not provided by the core are installed at runtime through `@utils/npm_install("pkg")` at the point of use (never added to core `package.json` for a plugin, never assumed present).
3. **Old-core compatibility (frozen `@utils/*` allowlist)**: TPM auto-updates plugins onto cores of arbitrary age. Only `@utils/*` modules already shipped in released cores may be statically imported:
   - Classic allowlist: `pluginBase`, `pluginManager`, `htmlEscape`, `runtimeManager`, `pathHelpers`, `safeGetMessages`, `lowdbStore`, `authGuards`, `cronManager`, `npm_install`, `telegramFormatter`, `entityHelpers`, `telegraphFormatter`, `generationContext`, `banUtils`, `tlRevive`, `sudoDB`, `aliasDB`, `conversation`.
   - Next allowlist: `pluginBase`, `pluginManager`, `logger`, `runtimeManager`, `errorHelpers`, `htmlEscape`, `pathHelpers`, `safeGetMessages`, `lowdbStore`, `mtcuteTypes`, `asyncHelpers`, `entityTypeGuards`, `authGuards`, `clientInternals`, `cronManager`, `npm_install`, `telegramFormatter`, `entityHelpers`, `telegraphFormatter`, `generationContext`, `banUtils`, `runtimeAccess`, `tlRevive`, `tlTypes`, `sudoDB`, `aliasDB`, `conversation`.
   - Adding a new static `@utils/*` import is a breaking change for old cores — the architecture guard rejects it unless the allowlist is deliberately extended with an ADR.
4. **Edition API matrix** (never mix):
| Concern | Classic plugin repo (`TeleBox-Plugins`) | Next plugin repo (`TeleBox-Next-Plugins`) |
|---|---|---|
| Message type | `teleproto` `Api.Message` | `@mtcute/dispatcher` `MessageContext` |
| Message text | `msg.message` (or `msg.text` CustomMessage getter) | `msg.text` |
| HTML output | `msg.edit({ text, parseMode: "html" })` / `msg.reply({ text, parseMode: "html" })` | `thtml`/`html` template from `@mtcute/html-parser` |
| Error helper | local `ge()` / inline checks (no `@utils/errorHelpers` in Classic) | `getErrorMessage` from `@utils/errorHelpers` |
| Logger | `console.*` (intercepted by core logger) | `logger` from `@utils/logger` (or console) |
| Forbidden | `@mtcute/*`, `MessageContext`, `thtml` | `teleproto`, `parseMode` options on mtcute calls |

5. **No reserved-name collision**: catalog names must not equal a core built-in plugin name from `TeleBoxOrg/TeleBox-Next/src/plugin/*.ts` (currently collision: `exec` in both editions — shadowed by built-in; pending decision).
6. **Built-in loading order**: core loads `plugins/*.ts` first, then `src/plugin/*.ts`; built-ins override same-named commands. A plugin cannot override a built-in.

## State & storage

- Plugin state lives under `<cwd>/assets/<name>/` via `createDirectoryInAssets`; small mutable state uses `@utils/lowdbStore` (`openStore`) for 55 plugins per edition (old-core compat for the remaining 54 is a pending product decision — do not convert more plugins to `lowdbStore` until decided). Whole-state caches (e.g. `fbi`) use atomic JSON files.
- Do not write into core files (`config.json`, `src/`).

## Workflows & CI (target)

- `validate` job: `scripts/validate-plugins.cjs` (catalog schema/canonical URLs/file existence/reserved names/README sync) + `scripts/check-plugin-arch.cjs` (frozen `@utils/*` allowlist, forbidden platform imports, single-file rule, no `outdated/` leaks into catalog).
- `typecheck` job: shallow checkout of `TeleBoxOrg/TeleBox-Next` (main), `npm ci`, copy every catalog plugin into `<core>/plugins/<name>.ts`, run `npx tsc --noEmit` (core tsconfig includes `plugins/**/*`). Baseline: all catalog plugins pass with 0 errors.
- `update-readme.yml`: single canonical `scripts/update-readme.js`; PRs run read-only sync check; only `push` to `main`/schedule may commit README updates.
- `daily-commit-summary.yml`: daily Telegram summary; note Next edition copy currently checks out `TeleBox-Plugins`/`TeleBox` (copy-paste bug — see deviations).
- `notify-teleboxlabs-sync.yml`: on `main` push dispatches `awaEmpty` fork mirror sync. Pushing any non-main branch triggers nothing.

## Testing & validation strategy

- Repo-local static validators (fast, no install): catalog + architecture rules.
- Full contract verification: drop plugins flat into the core worktree (`plugins/<name>.ts`) and run core `tsc --noEmit`; core `npm test`.
- Plugin runtime smoke/unit tests do not exist yet; new code must at minimum pass static guards + core typecheck. Do not add a separate test framework until it fits the single-file distribution model (e.g. validator fixture tests only).

## Edition-specific debt (Next plugins)

- `daily-commit-summary.yml` (identical byte-for-byte to Classic's copy) checks out `TeleBox-Plugins` / `TeleBox` even in the Next repo — reports Classic commits from the Next automation.
- Next plugins rely on `@mtcute/core` (53 plugins) and `@mtcute/html-parser` (105 plugins) that Next core does not declare directly (fixed in Next core N-09).
- 5 plugins import `long` (only installed transitively via mtcute).
- `exec/exec.ts` passes teleproto-style `parseMode: "markdown"` to mtcute `msg.edit` (ignored by mtcute; shows raw backticks) — same in Next core built-in `src/plugin/exec.ts` (N-17).
- `speedtest` requires `adm-zip` without `npm_install` (same as Classic).
- `autoextend` missing from catalog (Classic-only, pending port).


## Audit baseline (Next plugins)

- Catalog entries: **127**; 131 `.ts` files / 96,607 lines; unlisted dirs: `outdated/`, `sanitizeFileName/`, `scripts/`.
- Typecheck contract baseline: all 127 catalog plugins staged flat into Next core `b6a994e`: **0 errors**.
- README sync: in sync at baseline.
- Static import scan: 129 plugins import `@utils/pluginBase`; 115 `pluginManager` (111 only `getPrefixes`); 113 `logger`; 107 `runtimeManager`; 95 `errorHelpers`; 76 `htmlEscape`; 67 `pathHelpers`; 61 `safeGetMessages`; 55 `lowdbStore`; 45 `panelAdapter` usages.


## Spec deviations / debt ledger

See edition-specific debt above + pending decisions.

## Out of bounds / product constraints

- Do not port plugins between editions as part of governance (platform conversions are product work).
- Do not delete `outdated/`, `sanitizeFileName/`, `codeInterceptor/`, or the duplicate `exec` catalog entry without explicit approval (recorded in task pool).
- Do not touch `plugins.json` descriptions unless fixing a verified mismatch; README auto-sync must remain consistent.
- Commit author: `TiaraBasori <mintabyss233@gmail.com>`.
