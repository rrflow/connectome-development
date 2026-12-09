# The window title, the palette and links reach every project view

**Status:** active landing evidence
**Owner:** the native RRFlow client work, after pull request 147

## Change brief

**Baseline:** the sidebar hiding branch at `4364bf93` (pull request 147, in CI), which builds on pull requests 144 to 146.

**Why:** the owner, 2026-12-07, asked for the inherited client's code to be authored as RRFlow and taken out of Connectome. The row "View catalogue, sidebar and view routing" was partial. Three of its five listed regressions were on project routes: the window title said only "Connectome", the palette had no command per view, and `connectome://` links and `NavigateViewEvent` could reach only the Query view and the Explorer.

**Current behaviour:** the title has no project or view name, the palette offers a fixed list of nine project commands, and a link reaches only `query` or `tables`.

**Target:**
- The window title reads "<view> - <project> - Connectome" on a project view, and "Connectome" elsewhere, with "(Pinned)" kept.
- Every view of the route tree has a palette command "Open <area>: <view>" that takes a keyboard shortcut in Settings. The list comes from the route files, as the sidebar does.
- `connectome://<area>/<view>` opens that view of the open project. `connectome://query` and `connectome://tables` keep their meaning, an area alone opens its first view, and a link that names no view opens nothing.
- Intents name the view they open by its path, so `NavigateViewEvent` carries a project path.

**Failure oracle:**
- the title misses the view or the project on a project route;
- a view of the route tree has no palette command, or the command opens another view;
- a link to a known view opens nothing, or a link to an unknown one navigates;
- a type check, lint, unit test or file-size check fails.

**Stop conditions:** none reached.

**Research decision:** none.

**Trace and debugging decision:** none.

## Verified for the record

*Changed:*
- `src/app/router/project-menu.ts`: `viewAt`, `windowTitle` and `linkedView`.
- `src/shell/components/App/hooks/title.tsx`: the title from the route and the saved project's name.
- `src/shell/components/App/hooks/view.tsx`: opens any project view a request names.
- `src/providers/Commands/project-commands.tsx`, `commands.tsx`: `viewCommands`, one bindable command per view.
- `src/shared/types.tsx`, `src/shared/util/platform/intents.tsx`: `IntentTarget` is a view path.
- `src/adapter/desktop.tsx`, `src-tauri/src/open.rs`: a link passes its path as well as its host.
- `scripts/test-view-routing.mjs` (new, four tests, in `npm run check`).
- `tests/smoke/view-routing.spec.ts` (new): opens a project, checks the title, opens Knowledge: Schema from the palette and checks the address and title.

*Ledger:* "View catalogue, sidebar and view routing" stays partial. Two regressions are left: views unmount on tab change, and there are no view animations. Counts are unchanged: 171 native, 51 partial, 154 not yet native out of 348.

*Local verification (Linux):* `npm run check` (including the four new tests) and `vite build` passed. `rustfmt --check` passed on `open.rs`.

## Checks not run

- No live RRD proof: the change makes no engine call.
- The render smoke test was not run locally because Playwright browsers are not installed here; CI runs it.
- The desktop build was not run locally; CI's native jobs build it.
