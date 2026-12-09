# The graph canvas gets a right-click menu, a fresh layout and a moving dot grid

**Status:** active landing evidence
**Owner:** the native RRFlow client work, after pull request 142

## Change brief

**Baseline:** `main` at `da5ba003` (pull request 141 merged); `main` at `a90290ad` (pull request 142 merged) is merged in before the counts.

**Why:** the owner, 2026-12-07, asked for the inherited client's code to be authored as RRFlow and taken out of Connectome. The row "Diagram navigation: zoom, fit, reset, tiny mode" was partial: the canvas had no context menu, no re-layout action and no compact rendering at low zoom. The inherited canvas also drew a dotted background.

**Current behaviour:**
- The shared canvas had Zoom in, Zoom out and Fit to view buttons only.
- Right-clicking it opened the browser's own menu.
- A drawing updated in place could not be laid out again.
- The background was plain.

**Target:**
- Right-clicking any graph on the shared canvas opens its own menu: select the node under the pointer, zoom in or out, fit to view, and lay out again.
- Lay out again runs the layout afresh. It appears only where a drawing updates in place, because a drawing without `layoutKey` is laid out afresh on every change already. The toolbar gains the same button.
- The background is a dot grid that pans and scales with the camera, and is hidden when zoomed far out.

**Decision on compact rendering:** none is added. sigma draws every node as a dot at every zoom, drops labels below 9 rendered pixels, and draws only what is on screen. The inherited tiny mode existed because its nodes were field cards. Fields inside nodes remain the gap of "Diagram node appearance modes".

**Failure oracle:**
- the browser's own menu opens over the canvas;
- the menu offers Lay out again where it would change nothing;
- the dots stay still while the drawing pans, or keep their spacing while it zooms;
- a type check, lint, unit test or file-size check fails.

**Stop conditions:** none reached.

**Research decision:** sigma 3.0.2's own `rightClickNode` and `rightClickStage` events were read in `node_modules/sigma`; they pass the original mouse event, whose default is prevented. No other upstream source was read.

**Trace and debugging decision:** none.

## Verified for the record

*Changed:*
- `src/shared/ui/graph/GraphMenu.tsx` (new): the right-click menu.
- `src/shared/ui/graph/GraphLegend.tsx` (new): the legend, moved out of the canvas.
- `src/shared/ui/graph/GraphCanvas.tsx`: menu state and sigma's right-click events; a `generation` that Lay out again raises, so the next layout does not reconcile in place; the Lay out again button; the dotted background. It drops from 606 to 554 lines, and `scripts/file-size-baseline.json` holds it at 554.
- `src/shared/ui/graph/camera.ts`: `followDots`.
- `scripts/test-graph-camera.mjs` (new, in `npm run check`): four tests covering the starting spacing, zoom and pan, hiding when far out, and listener cleanup.
- `tests/smoke/connectome.spec.ts`: right-clicks the record graph, expects Fit to view and Lay out again, lays it out again and expects the menu closed and the graph still drawn.

*Ledger:* "Diagram navigation: zoom, fit, reset, tiny mode" moves from partial to native. Counted after merging pull request 142, of 348:

| Status | Rows | Before |
| --- | --- | --- |
| Native | 168 | 167 |
| Partial | 53 | 54 |

157 are not yet native.

*Local verification (Linux):* `npm run check` and `vite build` passed.

## Checks not run

- No live RRD proof: the change makes no engine call.
- The render smoke tests (Playwright) were not run locally because the browsers are not installed here; CI runs them, including the new menu check.
- No window capture of the menu or the dot grid.
