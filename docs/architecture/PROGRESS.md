# Governance Progress Log — TeleBox-Next-Plugins

Baseline commit: `b6a994e`.

## Round 0 — Baseline & architecture docs (2026-12-31)
- - Catalog entries: **127**; 131 `.ts` files / 96,607 lines; unlisted dirs: `outdated/`, `sanitizeFileName/`, `scripts/`.
- Typecheck contract baseline: all 127 catalog plugins staged flat into Next core `b6a994e`: **0 errors**.
- README sync: in sync at baseline.
- Static import scan: 129 plugins import `@utils/pluginBase`; 115 `pluginManager` (111 only `getPrefixes`); 113 `logger`; 107 `runtimeManager`; 95 `errorHelpers`; 76 `htmlEscape`; 67 `pathHelpers`; 61 `safeGetMessages`; 55 `lowdbStore`; 45 `panelAdapter` usages.

- Audited against core `TeleBoxOrg/TeleBox-Next` and sibling edition plugin repo.
- Added `docs/architecture/{README,DECISIONS,TASK_POOL,PROGRESS}.md`.

## Round 1 — Architecture entropy reduction (governance campaign)
- Branch `refactor/arch-governance` pushed to origin; PR: https://github.com/TeleBoxOrg/TeleBox-Next-Plugins/pull/4
- Commits: docs architecture map/ADRs/task pool; `chore(ci)` catalog validators + CI typecheck job (mirrors Classic edition, targets `TeleBoxOrg/TeleBox-Next`).
- Metrics: 127 catalog plugins; validators pass; README in sync; CI typecheck job runs `TeleBox-Next` core on GitHub Actions on push/PR.
