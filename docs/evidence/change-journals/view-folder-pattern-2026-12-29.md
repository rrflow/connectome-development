# The view-folder pattern is declared

**Status:** rules only; not enforced, nothing moved
**Date:** 2026-12-29

## Why

Required by the owner on 2026-12-29: navigation is generated from folder and file conventions with no
hand-written routes; each view keeps its rendering code in its own `ui` folder, built from one
primitive per kind of element; views open as a tab, a window or an overlay. The engine repository's
framework (section 1.5) states the pattern; this declares it for Connectome before any file moves.

## What changed

| File | Change |
|---|---|
| `structure.json` | new `views`, `sections` and `navigation` blocks, declared with `enforced: false`; `layers.app` no longer lists `sections` |
| `STRUCTURE.md` | the inside of a view, the two declarations, the navigation rule, what the `ui` layer holds, how a rule is turned on with a baseline |
| two journals of this day | a quoted prompt replaced by a restatement |

No source file moved. No existing rule is loosened. Folder depth stays four below `src/`.

## Binding condition for the package that builds the first view in the pattern

The structure check must fail when any `view.json` exists while `views.enforced` is `false`.

## Checks

| Command | Result |
|---|---|
| `pnpm check` | exit 0; structure holds, 0 recorded breakages |
| `node scripts/test-structure.mjs` | 10 pass |

Written by the interface specialist agent and audited by the warden agent, which refused the first
version (part folders made five levels; one mismatch in `layers.app`); both were corrected.

## Not done

- The generator, the checker's view rules, `scripts/check-navigation.mjs` and every move.
- Open: whether the LSM, KV and CLD pages are one view with a parameter or three.
- Not read: feature view bodies, `src-tauri`.
