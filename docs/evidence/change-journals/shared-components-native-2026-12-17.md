# The small parts of the window are authored natively

**Status:** built; the engine is pinned at `92212b71`
**Date:** 2026-12-17

## Why

Owner, 2026-12-16: "resume getting rrflow natively supporting all the remaining code in
connectome". Buttons, rows, panes, titles, links, paging, the window that asks for confirmation and
the hooks under all of them were the upstream client's, in folders the development framework (1.5)
does not have.

## Where they went

| Subject | Now |
|---|---|
| buttons, rows of a list, forms, paging | `src/shared/ui/controls/` |
| panes, drawers, what covers a part that loads | `src/shared/ui/layout/` |
| titles, labels, links, breadcrumbs, introductions | `src/shared/ui/text/` |
| the window that asks for confirmation | `src/shared/ui/confirm/` |
| small hooks, and the look on screen | `src/shared/ui/hooks/`, `theme/useColorScheme.ts` |
| the window's address, and places to lead back to | `src/app/router/` |
| what every window stands in, and the page for a crash | `src/app/frame/` |
| saved connections and their templates | `src/shell/connections/` |
| installing an update | `src/shell/notices/useUpdate.tsx` |

`src/hooks` and `src/providers/Confirmation` are gone.

## Defects fixed

- A Shift let go in another window counted as held, so deleting a template, or installing another
  major version, was done without the question being asked.
- The page shown for a crash failed itself when an error's cause was not text.
- Choosing the page length that was chosen already set it to nothing, and leaving the page's number
  empty went to the first page.
- A drawer's edge could stop following the pointer, and gathered listeners as it was drawn again.
- An update that failed could not be tried again.
- Links out of Connectome could not be reached from the keyboard.
- Variables typed less than 50 ms before the Query view was left were lost.
- In the light look chosen by the system, a window was dark for its first frame.

Removed because nothing used it: typing a word to confirm.

## Evidence

- `tests/smoke/confirmation.spec.ts`: the Shift test fails on the old code. Two more guard what was
  already right: Enter on the button that keeps a thing keeps it, and the question takes the
  keyboard.
- `tests/smoke/explorer.spec.ts`: an empty page number and the same page length change nothing.
- All 35 views captured on a real engine and compared with captures from before: the layout is the
  same, and what differs is times, ids and live counters. Settings and the overview looked at in
  the light look.

## Not done

- The other defects were found by reading and have no test that failed on the old code.
- No update was installed, and no crash was caused in the desktop application.
