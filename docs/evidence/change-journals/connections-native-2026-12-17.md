# Making and changing a connection is authored natively

**Status:** built; the engine is pinned at `92212b71`
**Date:** 2026-12-17

## Why

Owner, 2026-12-16: "resume getting rrflow natively supporting all the remaining code in
connectome". The page that makes a connection, the window that changes one and the fields under both
still held the upstream client's lines, and the page and the window each wrote their own copy of the
control-plane fields.

## Where they went

| Subject | Now |
|---|---|
| name and icon, engine, control plane and labels, once for every form | `src/shell/connections/*Fields.tsx` |
| what the engine at a typed address answers | `src/shell/connections/EngineAnswer.tsx` |
| the window that changes a connection | `src/shell/connections/ConnectionEditor.tsx` |
| the page that makes one, its templates and its summary | `src/features/create-connection/` |
| why a connection of either kind cannot be saved | `connectionProblems` in `src/rrflow/client/runtime-profile.ts` |

`src/components/ConnectionDetails` and `src/modals` are gone. What a part of the form is for is one
step away, on the mark beside its title.

## Defects fixed

- A folder or file with a space in its path could not be typed: `C:\My Projects` became
  `C:\MyProjects`.
- A connection whose save failed stayed in the list, though the page said it was not saved.
- Choosing the other kind of connection threw away its name and address.
- A button that would not save did not say why, and Enter in a field did nothing on the page.
- A template applied to an enterprise connection left it half of each kind.
- A change that could not be saved put back the whole list of connections, not only the one.
- The answer of the engine at the address typed before was shown beside the new address.
- A template could be saved without a name.

## Evidence

- `tests/smoke/connections.spec.ts`: four tests, for the first four defects. Each was run on the
  old code first and failed there.
  A fifth changes a saved connection in its window and finds the change after a reload.
- The page pictured in the browser before and after, for both kinds: same summary, fields and colors.
- `tests/smoke/confirmation.spec.ts`: one test could press a button before the question had opened.
  It now waits for the question; 120 runs in a row pass.

## Not done

- The last four defects were found by reading and have no test that failed on the old code.
- No enterprise control plane was connected to, and no engine over SSH.
- The forms were looked at in the browser build, not in the desktop application.
