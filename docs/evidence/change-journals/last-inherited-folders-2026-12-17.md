# The last inherited files and folders

**Status:** built; the engine is pinned at `92212b71`
**Date:** 2026-12-17

## Why

Owner, 2026-12-16: "resume getting rrflow natively supporting all the remaining code in
connectome". After the desktop process, what still came whole from the upstream client was the file
that starts the window, three style files and the typings. The folders `components`, `screens`,
`spokes` and `startup` held RRFlow's own code in places the development framework (1.5) does not
have.

## Where they went

| Subject | Now |
|---|---|
| starting, and the window's frame and sidebar | `src/app/start.tsx`, `src/app/App.tsx`, `src/app/layout/` |
| the projects of this computer | `src/shell/projects/` |
| blocks of code | `src/shared/ui/code/` |
| a table's query indexes | `src/shared/ui/query-index/` |
| a row with buttons of its own | `src/shared/ui/controls/RowActions.tsx` |
| the overview | `src/features/overview/components/` |

Removed: the styles of Paper variants and the width steps nothing used, and six GOVERNANCE.md files
of 2026-03 that describe "spokes", a structure the framework replaced. `src/features/GOVERNANCE.md`
stays; a check names it.

## Defects fixed

- The menu of a project's card, of a connection template and the button of a saved query were
  buttons inside a button, and could not be reached from the keyboard.
- Clearing a project's query history and deleting a saved query were done without asking.
- The overview's "Start here" sent a person to menus that no longer exist.

## Evidence

- `tests/smoke/connections.spec.ts` and `query-view.spec.ts`: the card's menu and the two questions
  each have a test that failed on the old code.
- All views captured on a real engine and compared with before: live values differ. The overview in
  both looks and the template rows were looked at beside the old build and are alike.

## Not done

- The template's and the saved query's buttons have no keyboard test of their own.
- `features/runtime` still holds the folders the framework names as its own migration.
- The ledger `docs/inherited-capability-parity.json` still counts capabilities of the upstream client
  that RRFlow does not have yet. This is about code, not about those.
