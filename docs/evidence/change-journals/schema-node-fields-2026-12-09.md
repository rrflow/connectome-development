# The schema diagram can draw each table's fields beside it

**Status:** active landing evidence
**Owner:** the native RRFlow client work, after pull request 148

## Change brief

**Baseline:** the view routing branch (pull request 148, in CI), which builds on pull requests 144 to 147.

**Why:** the owner, 2026-12-07, asked for the inherited client's code to be authored as RRFlow and taken out of Connectome. The row "Diagram node appearance modes" was partial: the native diagram drew one-line names or counts, listed properties only in the hover card, and drew every table's border the same.

**Current behaviour:** "Tables show" offers Names and Counts. Properties show only on hover. A strict table and a looser one look the same.

**Target:**
- "Tables show" gains Fields, in the diagram's toolbar and in Settings.
- With Fields, each table gets a card beside it: its name in bold, a relation's from and to, then each property with its value type and ", required" when required. A card lists twelve properties, then "and N more properties". A table with none says "No properties declared."
- A strict table's card has a solid border and any other mode a dashed one. The selected or hovered table's border is thicker.
- A card that fits on neither side of its node falls back to the one-line name, so no table loses its label.
- The card belongs to the shared canvas: any graph can give a node `card` lines.

**Failure oracle:**
- a property, its type or whether it is required is missing from a card, or a relation's ends are;
- a strict table draws dashed, or a looser one solid;
- a saved Fields setting is lost on load, or an unknown value survives;
- a type check, lint, unit test or file-size check fails.

**Stop conditions:** none reached.

**Research decision:** none.

**Trace and debugging decision:** none.

## Verified for the record

*Changed:*
- `src/shared/ui/graph/live-layout.ts`: `NodeCard`, and `CanvasNode` (moved here from `GraphCanvas.tsx`) carries an optional card into the layout's node attributes; a live update replaces a changed card.
- `src/shared/ui/graph/drawing.ts`: `measureCard` and `drawCard`.
- `src/shared/ui/graph/labels.ts`: places a card right or left of its node clear of other labels and controls, or falls back to the name; a hovered card node keeps its card.
- `src/features/runtime/models/schema-graph.ts`: `nodeCard`; `nodeLabel` takes `fields`.
- `src/features/runtime/models/schema-diagram.tsx`: the Fields choice and the cards.
- `src/shared/types.tsx`, `constants.tsx`, `migrator.ts`, `preferences.tsx`: the `fields` value.
- `scripts/test-schema-graph.mjs` (two tests) and `scripts/test-config-migration.mjs` (one test).

*Ledger:* "Diagram node appearance modes" stays partial. Left: a card lists twelve properties, not a scrolling list; the saved picture draws names, not cards; Counts does not count constraints or events; cards fall back to names where they do not fit. Counts are unchanged: 171 native, 51 partial, 154 not yet native out of 348.

*Local verification (Linux):* `npm run check` and `vite build` passed.

## Checks not run

- The cards were not seen drawn: Playwright browsers are not installed here, and no smoke test draws the schema diagram.
- No live RRD proof in this change: the diagram's schema read was proved live on 2026-12-09 (`rrd-proof/schema-indexes`), and this change adds no engine call.
