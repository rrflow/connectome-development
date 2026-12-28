# The layers are in the order the code depends in, and nothing imports upward

**Status:** built
**Date:** 2026-12-28

## Why

Owner, 2026-12-28, on the 70 breakages then left: "why are you not fixiing them".

62 of the 70 were files importing a layer above them. The first attempt to fix them file by file
proposed moving the engine client's own types into `shared`, the opposite of the owner's rule.
That showed the fault was the layer order declared the day before, which was the session's guess:
it put the component library at the bottom and settings inside the window shell, when the code
has the component library drawing engine values and the adapters, the editor and the engine
client all reading settings.

## What it does

The order was measured from the imports and the folders moved to match it.

1. **`src/ui/`** is the component library, out of `shared`, above the engine client. 80 files.
2. **`src/config/`** is settings (schema, store, reading one), out of `shell`, near the bottom.
3. **`src/navigation/`** is the menu, links and the current place, out of the application's top
   layer, where every layer below had been reaching up for them.
4. **`src/rrflow/ql/`** is the query language as the engine reads it, out of the editor. Only the
   engine client used it. Its name is the Rust crate's.
5. **`shared`** keeps pure functions, hooks, assets, the event bus and the notice channel.
6. **Five index files are named files, and three files that only re-exported are gone**; what
   imported them imports the file that holds the thing.

Two changes are code, not moves:

- **A notice channel** (`src/shared/notices.ts`). Four adapter files called the interface's notice
  function directly. They now raise a notice; `ui/notices/Notify.tsx` shows what is raised, and a
  notice raised before the interface is ready waits in order.
- **The root route is given its window.** It imported the application. The router is now created
  with the window in its context and the root route reads it from there.

**The gate's list is empty: 205 that morning, 0 now.**

## Faults met and repaired on the way

- Source files that Node test scripts load directly cannot use the `~/` alias. The mover turned
  their relative imports into aliases, three times. Repaired once by finding all 154 files those
  scripts reach and writing their imports relative, with extensions.
- Two lazy imports and two scripts named a removed re-export file.
- The record of inherited capabilities cited moved files by short path; rewritten and re-rendered.

## Evidence

| What | Result |
|---|---|
| `node scripts/check-structure.mjs` | holds: 0 recorded, none new |
| `tsc --noEmit` | no error |
| `scripts/test-notices.mjs` | 1 passed: early notices wait in order; later ones are shown at once |
| `scripts/test-structure.mjs` | 10 passed |
| `pnpm check` | pass |
| `pnpm build`, then the whole browser suite | 107 passed |

## Not done

- **Not pushed** when written: Connectome's `main` was red (alarm 202) for want of a macOS runner.
- No file is split. `Tasks.tsx` is 1,869 lines, one component of it 1,522.
- No `.page` or `.section` file exists yet, so that rule is still unchecked.
- The names `ui`, `config` and `navigation`, and the name `current-adapter.ts`, are the
  session's. The order of the layers is measured; their names are not the owner's words.
- The notice channel is covered by its own test and by the browser suite passing; no browser test
  raises a notice from an adapter.
- The native suite was not run.
