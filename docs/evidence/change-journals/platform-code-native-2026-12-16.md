# Where Connectome runs is authored natively, and typing stays where it was put

**Status:** built; the engine is pinned at `92212b71`
**Date:** 2026-12-16

## Why

Owner, 2026-12-16: "resume getting rrflow natively supporting all the remaining code in
connectome". `src/adapter` held the upstream client's desktop, browser and container code. The
development framework (1.5) gives it `src/platform`.

## Rewritten

| File | Subject |
|---|---|
| `platform/adapter.ts` | what Connectome needs from where it runs |
| `platform/browser/` | a page, and a container's page with connections of its own |
| `platform/desktop/desktop.ts` | the window, files, and the calls that serve a project |
| `platform/desktop/engine-events.ts` | what the engines of this computer do and print |
| `platform/desktop/opened-resources.ts` | files and links the system asks Connectome to open |
| `platform/desktop/query-files.ts`, `updates.ts` | query tabs that are files; newer versions |

`desktop` is undefined in a page, so code for the desktop asks for it and no longer casts.

## Defects fixed

- A query file that could not be read opened as a blank tab, and typing in it wrote the blank
  tab over the file. The tab now says so, is read-only, and can read the file again. This was
  in the Query view as rewritten in #178.
- The contents editor of a new record took the keyboard from a field a person had already gone
  to, so a typed id landed in the contents and the record got a generated one. An earlier
  comment blamed the form's reset; a log of the events showed the typing arriving elsewhere.
  Anything that asks for the focus now stops when a person has gone to another field.
- Closing the browser's file window left Connectome waiting for ever.
- A file too large to open was reported again with every later file.
- "Check for updates" said nothing when there was no newer version or the check failed.

## Evidence

- `tests/smoke/explorer.spec.ts`: a field chosen as the form opens keeps the typing. It fails on
  the old behaviour. The older test that lost the id now and then passed 240 times of 240 under
  the load that had broken it 3 times of 120.
- Desktop application on a real engine: a `.rrflowql` file opened by the system, edited and
  saved; made unreadable, typed over, unchanged; read again and saved again.

## Not done

- The container's page was type-checked and not run in a container.
- macOS and Linux windows were not opened here.
- A file opened while no project is open has to be opened again once one is.
