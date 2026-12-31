# Optimization Task Pool — TeleBox-Next-Plugins

Status legend: `todo` / `in-progress` / `done` / `pending-decision` / `blocked`.

| ID | Priority | Status | Task | Notes / acceptance |
|---|---|---|---|---|
| P-N-01 | P0 | todo | Add canonical static validators (byte-identical logic to Classic except `repo-meta.json`) | `plugins.json` schema/canonical URLs/file existence/reserved names/README sync; `@utils/*` allowlist; Next forbidden imports (`teleproto`); single-file rule; fixture tests |
| P-N-02 | P0 | todo | Extract `scripts/update-readme.js` canonical + rewrite `update-readme.yml` | byte-identical to Classic; PR read-only; already has `desc || ''` guard in workflow — keep in script |
| P-N-03 | P0 | todo | Add `.github/workflows/ci.yml` (validate + core contract typecheck vs `TeleBoxOrg/TeleBox-Next` main) | stage catalog plugins flat in Next core worktree, `npm ci` + `npx tsc --noEmit`; baseline 0 errors |
| P-N-04 | P1 | todo | Fix `daily-commit-summary.yml` wrong-repo checkout (`TeleBox-Plugins` + `TeleBox` currently in Next repo) | align repo refs/paths to Next repos (`TeleBox-Next-Plugins`, `TeleBox-Next`); keep shared script copies identical; record behavior change in ADR |
| P-N-05 | P1 | todo | Audit phantom deps: `long` (5 plugins) + core `@mtcute/*` declarations (fixed in Next core N-09) | after N-09 Next core declares what it guarantees; plugin validator allowlists framework libs |
| P-N-06 | P2 | todo | Ensure shared files byte-identical with Classic repo | diff check in governance review |
| P-N-07 | P2 | todo | Fix Next `exec/exec.ts` invalid mtcute usage (`parseMode: "markdown"` on `msg.edit`) + duplicate builtin | coordinate with Next core N-17; removal pending decision |
| P-N-08 | P2 | todo | Audit `panelAdapter` + storage patterns consistency (read-only inventory) | report anomalies, no mass migration |


## Pending product decisions (recorded, do not execute)

- Delete `outdated/` (3 legacy plugins), `sanitizeFileName/`, Classic-only `codeInterceptor/` — unlisted from catalog, zero static importers (except direct URL users unknown).
- Remove duplicate built-in `exec` from both `plugins.json` catalogs and delete `exec/` dirs (core ships `src/plugin/exec.ts`; built-in shadows catalog copy; Classic copy has cross-edition `msg.text` bug).
- Port Classic-only `autoextend` plugin (PR #274) to Next catalog?
- Batch lowdb7 old-core compatibility wrapper for the remaining 54 plugins (asked once 2026-12-13, no answer — do not re-ask).
- Merge/deploy branches to `main` (public catalog auto-updates on all user bots).
