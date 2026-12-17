# The commands and their keys are authored natively, and every shortcut runs

**Status:** built; the engine is pinned at `92212b71`
**Date:** 2026-12-17

## Why

Owner, 2026-12-16: "resume getting rrflow natively supporting all the remaining code in
connectome". `src/providers/Commands` held the upstream client's command palette list, its
provider and its key handling.

## Rewritten, as `src/shell/commands`

| File | Subject |
|---|---|
| `model.ts` | what a command is and what choosing it does |
| `catalogue/` | the commands of the window, of the open project and of the Query view |
| `useCatalogue.ts`, `CommandsProvider.tsx` | the commands there are now, their keys, running one |
| `keys.ts`, `BindingKeys.tsx` | one name for each key: written, recorded, pressed and shown |

The recorder of a shortcut is `src/shell/settings/KeybindInput.tsx`.

## Defects fixed

- Keys were recorded by their place ("digit7", "comma") and matched by what they type ("7",
  ","), so a shortcut recorded on a digit or a sign never ran, nor did the standard zoom of the
  interface and the editors.
- Standard keys are written with `mod` and recorded ones with `ctrl`, so the window that records
  a shortcut never named the command that already had it.
- Saving without pressing a key silently took a command's shortcut away. Save waits for a key,
  and Remove does that.
- A key held while another window took over stayed held for the recorder.
- Settings showed no shortcut for the Query view's commands unless that view was open.
- Zooming went in steps of ten, to levels Settings could not show.
- Two tables of one name stopped Connectome, because two commands had one id.
- AltGr, which types characters such as "@", could run a shortcut with Control and Alt.

## Evidence

- `tests/smoke/keybindings.spec.ts`: three tests, each failing on the old code for its reason.
- `scripts/test-command-keys.mjs`: six tests of key names on Windows and macOS.
- Desktop application on a real engine: the interface zoomed in and out by its keys, a query
  opened and closed by its keys, and the menus, palette and list of shortcuts looked at.

## Not done

- Not tried on a Mac, nor with a keyboard that is not English; those rest on the unit tests.
- The editors' smallest zoom is 75%, as Settings always offered; the keys reached 50% before.
