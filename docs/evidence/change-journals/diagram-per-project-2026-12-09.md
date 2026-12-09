# Each project keeps its own schema diagram choices

**Status:** active landing evidence
**Owner:** the native RRFlow client work, after pull request 149

## Change brief

**Baseline:** the schema node fields branch (pull request 149, in CI), which builds on pull requests 144 to 148.

**Why:** the owner, 2026-12-07, asked for the inherited client's code to be authored as RRFlow and taken out of Connectome. Rows "Diagram options and defaults" and "Diagram layout options" were partial partly because every diagram choice was app-wide: changing the layout on one project's diagram changed it on every project, and the inherited view kept these per connection.

**Current behaviour:** the diagram's Layout, Tables show and hover controls write the app's defaults in Settings. Line style and links drawn can be changed only in Settings.

**Target:**
- Settings keeps the app's defaults. A choice made on a project's diagram is that project's own, saved with the project, and holds when the default changes.
- Choosing the default value again forgets the project's choice, so it follows Settings again.
- A Diagram options menu on the diagram sets line style and links drawn for the project, and "Use the app's defaults" forgets all of the project's choices.
- The config migration keeps only known options with known values in a saved project.

**Failure oracle:**
- one project's choice changes another project's diagram, or is lost when Settings changes;
- choosing the default leaves a stale choice behind;
- an unknown saved option or value survives loading;
- a type check, lint, unit test or file-size check fails.

**Stop conditions:** none reached.

**Research decision:** none.

**Trace and debugging decision:** none.

## Verified for the record

*Changed:*
- `src/features/runtime/models/diagram-choices.ts` (new): `resolveDiagram`, `chooseDiagram`, `hasOwnChoices`.
- `src/features/runtime/models/diagram-options.tsx` (new): `useDiagramOptions` and `DiagramOptionsMenu`.
- `src/features/runtime/models/schema-diagram.tsx`: draws with the project's options and writes choices to the project.
- `src/shared/types.tsx`: `DiagramOptions`, `DiagramChoices`, and `Connection.diagram`.
- `src/shared/util/config/migrator.ts`: keeps known diagram choices only.
- `scripts/test-diagram-choices.mjs` (three tests, added to `npm run check`) and `scripts/test-config-migration.mjs` (one test).

*Ledger:* both rows stay partial. Left in both: no choice of placement strategy and no Metro (orthogonal) links; nodes cannot be dragged. Counts are unchanged: 171 native, 51 partial, 154 not yet native out of 348.

*Local verification (Linux):* `npm run check` and `vite build` passed.

## Checks not run

- The diagram was not seen drawn: Playwright browsers are not installed here.
- No live RRD proof: this change adds no engine call; choices are saved in Connectome's own config.
