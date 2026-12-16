# The Query view is authored natively

**Status:** built and tested against engine `aad3d349`
**Date:** 2026-12-16

## Why

Owner, 2026-12-16: "resume getting rrflow natively supporting all the remaining code in
connectome", with explanation in "tooltips or popup modals". The Query view was the
largest block still holding the upstream client's lines, about 2,550.

## Rewritten

Everything under `src/features/query` that held upstream lines, and the editor store
`src/stores/query.ts`: the console and its panes, the script editor, variables, the tab
list, saved queries, history, the result pane with its controls and previews, the graph
labels, and the drag, rename and menu controls. What is sent to the engine did not change:
`services/execute.ts`, `script.ts` and `program.ts` were native already.

- `hooks/useDraft.ts` keeps each tab's editor and writes it; `hooks/useScriptLanguage.ts`
  is rrflowQL in the editor. Both were inside one component.
- Saved queries and history share `controls/SearchDrawer.tsx`; dragging is one file.
- How variables are written is a tooltip and no longer a paragraph under the editor.

## Defects that went with the old code

- Saving or duplicating a tab that is a file kept the file's path as the query.
- Saving just after typing kept the script of half a second before.
- Variables typed just before changing tabs could be written to the other tab.
- An editor was created at every redraw and thrown away.
- Escape in a tab's name kept the new name.

## Evidence

- 72 browser tests, one of them new: a query is saved as it reads at that moment, renamed,
  left alone by Escape, duplicated with its script, and the others closed.
- Every query state of the desktop capture, on a real engine, beside the capture from
  before the rewrite. Two flaws were seen there and fixed: a time in title case and a
  badge cut short.

## Not done

- A file tab was not driven in the desktop application: saving and duplicating one is
  covered by reading the code and not by a test.
- The editor component itself, the inputs and the shared utilities still hold upstream
  lines.
