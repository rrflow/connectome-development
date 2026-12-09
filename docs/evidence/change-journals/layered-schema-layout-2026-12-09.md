# The schema diagram draws in layers, with a direction

**Status:** active landing evidence
**Owner:** the native RRFlow client work, after pull request 143

## Change brief

**Baseline:** the graph menu branch at `b0002077` (pull request 143, green and in the merge queue). `main` is merged in once 143 lands.

**Why:** the owner, 2026-12-07, asked for the inherited client's code to be authored as RRFlow and taken out of Connectome. The row "Diagram layout options (algorithm, direction, strategy, line style)" was partial: the native schema diagram had ForceAtlas2 only, and the inherited algorithm and direction settings had been removed because nothing drew them.

**Current behaviour:**
- Every schema diagram is spaced by ForceAtlas2, so a chain of relations reads in no particular direction.
- Settings > Schema diagram has line style, links, hover and node content, and no layout.

**Target:**
- A layered layout authored in Connectome: links point one way, layer by layer, in a chosen direction.
- The diagram's toolbar gets a Layout control, and Settings > Schema diagram gets Layout: layered left to right (the default, as the inherited "Aligned" was), right to left, top to bottom, or spaced by links.
- The shared canvas takes the arrangement, so any graph can use it later.

**Algorithm (`src/shared/ui/graph/layered.ts`):**
1. A depth-first walk in sorted node order reverses back links, so a cycle still draws in layers.
2. Layers by longest path (Kahn's order).
3. Order within each layer by four barycenter sweeps, down then up.
4. Unlinked tables stand in columns of twelve after the last layer, as the inherited view put them to the right.

**Failure oracle:**
- a link points backwards in an acyclic schema;
- a node is placed twice or not at all, including in a cycle or with self links;
- Lay out again is offered on a layered drawing, where it would change nothing;
- an older saved setting loads as anything but a known layout;
- a type check, lint, unit test or file-size check fails.

**Stop conditions:** none reached.

**Research decision:** no upstream code was read. The method is the textbook layered drawing (cycle removal, layer assignment, crossing reduction by barycenters), written for RRFlow's own graph model.

**Trace and debugging decision:** none.

## Verified for the record

*Changed:*
- `src/shared/ui/graph/layered.ts` (new): `layerGraph(model, direction)`.
- `src/shared/ui/graph/live-layout.ts`: `Arrangement` and an `arrangement` argument to `layoutGraph`.
- `src/shared/ui/graph/GraphCanvas.tsx`: an `arrangement` prop. A layered drawing is laid out afresh on every change and never reconciled in place. The view buttons move to `GraphMenu.tsx` as `ViewButtons`, shared with the right-click menu, and the canvas drops from 554 to 527 lines; `scripts/file-size-baseline.json` holds it at 527.
- `src/features/runtime/models/schema-diagram.tsx`: the Layout control; the layout is part of the drawing's key.
- `src/shared/types.tsx`, `src/shared/util/config/defaults.tsx`, `src/shared/config/constants.tsx`, `src/shared/util/config/preferences.tsx`: the `defaultDiagramLayout` setting and its preference row.
- `src/shared/util/config/migrator.ts`: a saved value that is not a known layout loads as left to right.
- `scripts/test-graph-layers.mjs` (new, in `npm run check`): seven tests covering direction, cycles, self links, undirected graphs, unlinked columns, crossing order and `layoutGraph` choosing layers.

*Ledger:* the row stays partial with a narrower gap. Algorithm and direction are native. Still missing: the inherited three placement strategies (one is offered), orthogonal "Metro" link routing, a per-project choice and dragging nodes. Counts are unchanged: 168 native, 53 partial, 157 not yet native, of 348.

*Local verification (Linux):* `npm run check` and `vite build` passed.

## Checks not run

- No live RRD proof: the change makes no engine call.
- No render smoke test opens the schema diagram, and Playwright browsers are not installed here.
- No window capture of a layered diagram.
