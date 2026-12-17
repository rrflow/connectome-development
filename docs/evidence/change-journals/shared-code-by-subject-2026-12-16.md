# The shared code lives by its subject, and one window no longer undoes another

**Status:** built; the engine is pinned at `92212b71`
**Date:** 2026-12-16

## Why

Owner, 2026-12-16: "resume getting rrflow natively supporting all the remaining code in
connectome". `src/shared/util` held 26 files with upstream lines, and the engine's development
framework (1.3, 1.5) allows no folder of that name.

## Where it went

| Subject | Now |
|---|---|
| words, names, ids | `src/shared/lib/text.ts`, `values.ts` |
| notices and an error's details | `src/shared/ui/notices/` |
| the Mantine theme and its palette | `src/shared/ui/theme/` |
| files, window visibility, the browser's storage, the device | `src/platform/` |
| the saved configuration: reading, saving, defaults, migrations, backup, flags | `src/shell/config/` |
| what links and commands ask of the window | `src/shell/intents/` |
| the preferences | `src/shell/settings/preferences/` |

- A preference is data: its name, where it is kept and what may be chosen. One field draws all
  of them; before, each carried its own reading and writing functions. Each field now has the
  preference's name for a screen reader.
- Removed with nothing in their place, because nothing used them: text and flag-set
  preferences, the option grid, the startup lock, the image preloader, the editor store file,
  and the browser's read of a configuration from local storage.

## Defects that went with the old code

- Each window replaced its settings with its own earlier message, so the second of two quick
  changes could be undone.
- A message to the other windows that failed stopped saving until Connectome was restarted.
- A change made while a message was on its way was not sent to the other windows.
- An emptied number field saved "not a number".

## The engine pin

`92212b71` addresses an engram under its instance. System > Cluster history was refused before
it; with it, the engine answers that an ordinary project has no such record, because only its
cluster control creates one. The page says that now, and no longer shows it as an error.

## Evidence

- Live, on the pinned engine: 46 tests, one new for that answer. Two more need CI's staging.
- Every view, the settings and the stop and start of a project, captured in the desktop
  application on that engine with no step failing.

- `scripts/test-window-sync.mjs` and `scripts/test-text.mjs`: 10 tests.
- `tests/smoke/preferences.spec.ts`: a choice, a toggle and a number are kept over a reload, and
  a number stays in its range.
- Two windows of the desktop application: five settings changed at once in one stood there and
  arrived in the other; a change in the other came back. The violet look was seen here for the
  first time.

## Open

- The desktop window crashed in three captures in a row and then in none of the next three, all
  with the same build. In the two reports with a full record, every WebView2 process was made to
  crash at one address by a thread started for that, its graphics process last, 235 and 237
  seconds after launch and on different pages. That is how the browser dumps itself, and not a
  fault of a page. A game was running at the time and was not afterwards. The cause is not
  proven.
- Two windows that change different settings at the same moment: the later message wins.
