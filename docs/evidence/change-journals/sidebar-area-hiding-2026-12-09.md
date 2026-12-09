# Project areas can be hidden from the sidebar and shown again

**Status:** active landing evidence
**Owner:** the native RRFlow client work, after pull request 146

## Change brief

**Baseline:** the designer sections branch at `70ecbb9a` (pull request 146, in CI), which builds on pull requests 144 and 145.

**Why:** the owner, 2026-12-07, asked for the inherited client's code to be authored as RRFlow and taken out of Connectome. The row "Sidebar appearance and per-view hiding" was partial: the sidebar modes were native, but the inherited per-view checklist (`sidebarViews`, behind the `sidebar_customization` flag) went with the inherited view catalogue, and nothing hid a native area.

**Current behaviour:** every project area always shows on the sidebar.

**Target:**
- Each area's menu on the sidebar ends with Hide from the sidebar.
- Hidden areas gather under one "N hidden areas" entry. Its menu shows each area again, or all of them.
- The list is the appearance setting `hiddenSidebarAreas`, by the area's folder name, so it follows the generated area paths.
- A hidden area stays reachable by address and from its own tabs.
- It is not behind a feature flag.

**Failure oracle:**
- a hidden area still shows, or cannot be shown again;
- a malformed saved list breaks the sidebar, or the inherited `sidebarViews` survives loading;
- a type check, lint, unit test or file-size check fails.

**Stop conditions:** none reached.

**Research decision:** none.

**Trace and debugging decision:** none.

## Verified for the record

*Changed:*
- `src/screens/connectome/project-navigation.tsx`: Hide from the sidebar in each area's menu, and the hidden-areas entry.
- `src/shared/types.tsx`, `src/shared/util/config/defaults.tsx`: `hiddenSidebarAreas`, empty by default.
- `src/shared/util/config/migrator.ts`: keeps only names in the saved list and drops the inherited `sidebarViews`.
- `scripts/test-config-migration.mjs`: one test for that.
- `tests/smoke/sidebar-areas.spec.ts` (new): hides Knowledge, expects it gone and "1 hidden area" shown, shows it again.

*Ledger:* "Sidebar appearance and per-view hiding" moves from partial to native. Of 348:

| Status | Rows | Before |
| --- | --- | --- |
| Native | 171 | 170 |
| Partial | 51 | 52 |

154 are not yet native.

*Local verification (Linux):* `npm run check` and `vite build` passed.

## Checks not run

- No live RRD proof: the change makes no engine call.
- The render smoke test was not run locally because Playwright browsers are not installed here; CI runs it.
