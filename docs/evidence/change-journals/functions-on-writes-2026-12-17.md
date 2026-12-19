# Functions: what they are for, what they take, and the writes that run them

**Status:** built; the engine is pinned at `fb19b938`
**Date:** 2026-12-17

## Why

Owner, 2026-12-16: "resume getting rrflow natively supporting all the remaining code in
connectome". These are packages F1 and F2 of the engine's conversion plan and the rest of the
function rows of the ledger: the upstream client described a function, chose its types from lists, laid
out its body, offered its name in a query, and ran handlers when a table changed.

## What it does

- **What it is for** is kept with a function and shown in the list.
- **Input and output** are chosen: text, numbers, lists, objects with named values. JSON is still there.
- **Format** lays out the source, or says why it cannot be read and leaves it.
- **Runs on writes**: the engine runs the function before it commits a kind of write, to one table or
  any. Its answer decides whether that may happen, or is written with it as an event. It is set from the
  function, and from the table in the designer.
- A function that runs on writes can be changed. It could not before: what runs it names it by digest,
  so that moves on in the same save.
- A removed name can be used again, which needed a read of its own in the engine.
- A query offers the project's functions after `fn:`, but not those that give events, which a query may
  not call.
- Event tables can be designed.

| Subject | File |
|---|---|
| the catalogue, its calls, and the words and rules for writes | `src/rrflow/functions/` |
| the list and the window for writes | `src/shared/ui/writes/` |
| choosing a shape | `src/features/functions/components/ShapeEditor.tsx`, `services/shapes.ts` |
| bindings, natively | `src-tauri/src/rrd/client/functions/bindings.rs` |

`prettier`, which was already in the lock file through other tools, is now a dependency of its own. It is
loaded when Format is first used.

## Defects fixed

- **No table with fields could be edited in the designer on a real engine**, since the change of
  2026-12-09 that reads the schema from the engine's own description. The engine lists every declared
  field under `properties`; that was taken for settings of the table itself, which the designer refuses.
  The browser tests' stand-in engine answers the older shape, so they passed. The live test now holds it.
- The designer did not see the checks on a field, and saving would have dropped them. Such a table is now
  shown with that reason and not offered for editing.

## Evidence

- `src-tauri/src/rrd/client/process/functions.rs`, with a real engine: a function refuses a write and is
  named in the refusal, is changed while it runs, gives an event that is written, and is removed and made
  again under the same names.
- The desktop window with a real engine: a function written, described, laid out and set to run when a
  note is written; the table edited in the designer and still editable; a note with a title written and one
  without refused.
- `tests/smoke/functions.spec.ts` (five tests), `scripts/test-functions.mjs`, `test-table-designer.mjs`,
  `test-rrflowql-script.mjs`.

## Not done

- Permission for one function: the engine grants running functions as a whole (package A4).
- A function cannot give an event only sometimes; the engine takes every answer or refuses the write.
- A removal cannot be narrowed to one table; the engine's removals name none.
- Field checks and what an event is about cannot be edited in the designer (package S1).
- Windows only.
