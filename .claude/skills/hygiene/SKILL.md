---
name: hygiene
description: Check a change for modularity and separation of concerns, and keep AGENTS.md context files true. Use before calling any code change done, before committing, or when asked to review architecture or update agent context.
---

# Hygiene check

Run on the files this change touched (`git diff --stat` against the branch base).

## 1. Code
For each changed source file, fix (don't just note) anything that fails:
- **One job.** Can its purpose be said in one sentence without "and"? If not, or it passed ~400 lines, split it by job (`<job>.<module>.service.ts`).
- **Right layer.** Contracts and pure rules in `packages/zod-schemas` (no DB, no network); routers only validate and call one service; database work in services; calls to another service (Novu, S3, FCM, a webhook) in a client the tests can fake; storage in the DataWorker, never the main thread (`apps/frontend/src/worker/AGENTS.md`); shared web pieces in `packages/ui-mui`, never copied (ADR-030).
- **No forks.** Something added "for X" beside an existing "for Y" shares an interface or registry, not a copy. Names describe the thing, not its first producer.
- **Queries in Orchid ORM** (ADR-057). No `$query`, `whereSql`, `` sql`…` `` or driver `.query("…")` where the ORM has a method (where operators, `whereExists`, joins, aggregates in select, `onConflict`, subqueries as values). What must stay raw carries `// raw-sql: <why>`; `yarn lint:sql` checks.
- **Screens and words.** A changed screen follows `docs/design/direction.md` and passes `yarn check:design` (a new one is added to `SCREENS` in `apps/frontend/e2e/design.spec.ts`): colours, shadows and fonts from the theme (`yarn lint:design`; a literal the theme cannot reach carries `// design-literal: <why>`), loading, error and empty states drawn, usable at 390px. Every changed word a person reads follows `docs/design/voice.md` (sentence case, what happened and what to do, a failed call shows `describeError(error)`, "team" and "sign in"); a module with more than a few strings keeps them in `<module>.copy.ts`. An end-to-end test that matches the old words is updated in the same change.
- **No dead ends.** Moved or renamed code leaves no old file, alias or stale import; `yarn knip` is clean (ADR-015); a package's `dist` is rebuilt when another workspace imports it.

## 2. Context files (AGENTS.md)
- Find the nearest `AGENTS.md` for each changed folder (walk up). Update it if the change altered where things live, a contract, a rule an agent must follow, or a recipe. Fix anything now false.
- Add a folder `AGENTS.md` only if that folder has rules or recipes not obvious from its code and not fitting the parent file. Link it from the parent's Module Deep Dives.
- Keep each short: what's non-obvious and what must not be broken. No restating code, no history, no lists of files the tree already shows. Delete lines that stopped being true or useful. A folder file past ~30 lines is usually restating code: cut it before adding to it.
- A decision worth recording gets one line in the Decision Records table of the right AGENTS.md (root ADR-0xx, or the app's own series).

## 3. Verify
`yarn lint`, `yarn lint:sql`, `yarn lint:design`, `yarn knip`, `yarn check-types`, and the tests of the touched modules (`yarn workspace <app> test:run <path>`). For a changed screen, `yarn check:design`. Report what you changed under each heading, one line each.
