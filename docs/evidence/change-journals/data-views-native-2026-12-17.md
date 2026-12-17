# What shows a project's data is authored natively

**Status:** built; the engine is pinned at `92212b71`
**Date:** 2026-12-17

## Why

Owner, 2026-12-16: "resume getting rrflow natively supporting all the remaining code in
connectome". The grid of records, the list of tables, record links, the map, the record explorer and
the record inspector and editor still held the upstream client's lines.

## Where they went

| Subject | Now |
|---|---|
| the grid of rows, its headers, cells and record links | `src/shared/ui/table/` |
| the list of tables | `src/shared/ui/table-list/` |
| points and boxes, and the map | `src/shared/ui/geography/` |
| the record inspector, and the record editor's form | `src/shared/ui/inspector/` |
| a drawer that opens from the right | `src/shared/ui/layout/SideDrawer.tsx` |
| the explorer: one page of rows, its tools, each table's menu | `src/features/explorer/` |
| feature flags | `src/app/frame/FeatureFlagsProvider.tsx` |

`src/components/{DataTable,TablesPane,Geography*,RecordLink}`, `src/providers/Inspector` and
`src/providers/FeatureFlags` are gone.

## Defects fixed

- Creating a record under an id another record has wrote over that record without a word. The form
  now says that the id is taken and does not go on.
- Edited contents were replaced when the engine's copy of the record changed while a person typed.
- An edit could be previewed before the record had been read, which would have written it empty.
- The query results' grid put rows without a value first when it was ordered downwards.
- A column could not be ordered by from the keyboard, and did not say how it was ordered.
- A main button that could not be pressed looked as if it could, everywhere in the window.
- A copy that failed was announced as done.

## Evidence

- A real engine, before: a duplicate given its original's id was previewed as an ordinary write.
  After: refused in the form; under a free id it is created, then edited with Apply, and the form
  shows what the engine holds.
- `tests/smoke/explorer.spec.ts`: the taken id, kept typing, ordering from the keyboard and the look
  of a disabled button. `scripts/test-explorer.mjs`: rows without a value come last either way; its
  earlier expectation recorded the defect and was corrected.
- The explorer, inspector, editor and map captured on a real engine and compared with captures from
  before: same layout and colors, with a gap between a drawer's icon and its title. The explorer and
  inspector were also looked at in the light look.

## Not done

- Two windows creating the same id at the same moment are not kept apart: the form asks first, and
  the engine has no write that refuses an id that is held.
- Edits kept while the engine's record changes are not merged with that change; saving writes the
  contents typed. The test covers a refocused window, not a change made elsewhere.
- The replaced edit, the edit before reading and the failed copy were found by reading the code; no
  test failed on the old code for them.
