# Everything the window saves has one description

**Status:** built; the engine is pinned at `92212b71`
**Date:** 2026-12-17

## Why

Owner, 2026-12-16: "resume getting rrflow natively supporting all the remaining code in
connectome". The upstream client's list of types (`src/shared/types.tsx`), its list of constants, its
defaults and its migrations each described the saved configuration again, and none of them checked
it. Pre-release keeps no migrations, and the framework asks for one schema library and a load that
reports what it cannot read (1.5, C2 and C3).

## Where they went

| Subject | Now |
|---|---|
| the saved configuration: its shape, its types and its defaults | `src/shell/config/model/` |
| what a person can choose for a setting | `src/shell/config/options.ts` |
| what the native process says of its engines | `src/rrflow/projects/served.ts`, kept in `src/shell/stores/serving.ts` |
| the languages RRFlow has a client for | `src/rrflow/languages.ts` |
| the Query view's open editors | `src/features/query/state/editors.ts` |
| the connections a container offers | `src/platform/browser/container.ts` |

`src/shared/types.tsx`, `src/shared/config`, `src/stores` and `src/shell/config/migrations.ts` are gone,
and so is the second schema library, valibot.

## What changed

- A saved value that cannot be read gives way to its default, or takes with it the one connection,
  tab or query that is nothing without it. Before, it was taken as it was.
- What could not be read is named on screen, and the configuration as it was is set aside first:
  under `backups/` by the desktop, under another key by a browser.
- A backup made by a newer Connectome is refused, as a newer configuration already was.
- A person's own data in a workbench template is kept.

Removed because nothing read it: the settings for the sidekick and the update checker, the previous
version, the latest news, a tab's `valid` mark, the states of starting and cancelling an engine, and
the command "Reset guides", which cleared a list no guide used.

## Evidence

- `scripts/test-config-model.mjs`: eight tests of the description and of reading damaged input.
- `tests/smoke/preferences.spec.ts`: a partly unreadable configuration opens, says what was lost and
  is kept as it was.
- The preview desktop application opened on such a file: the good connection and the chosen look
  stayed, three faults were named, and the file set aside is the original byte for byte.
- All views captured on a real engine and compared with before. The four views that show the engine
  and differ most were looked at side by side: live numbers, times and ids.
- 105 native tests, one of them for the file set aside.

## Not done

- A configuration saved by the released application was not opened; the tests use written ones.
- Restoring a backup still replaces the list of connections, as it did.
