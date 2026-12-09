# A table's definition lists its query indexes; diagram nodes show counts

**Status:** active landing evidence
**Owner:** the native RRFlow client work, after pull request 139

## Change brief

**Baseline:** `main` at `11fc4c39` (pull request 139 merged).

**Why:** the owner, 2026-12-07, asked for the inherited client's code to be authored as RRFlow and taken out of Connectome. Two inherited features had engine support and no complete native view: a table's definition listed its indexes, and the designer's diagram nodes could show a table's counts.

**Current behaviour:**
- The Explorer's Show definition and the Schema view's table detail showed the schema registry entry with no query indexes.
- The schema diagram's nodes drew the table name only; the hover card named the model and mode.

**Target:**
- Both definitions list the query indexes the engine holds over the table: what each covers, its kind, build state, generation and rows, and the definition query on hover.
- A setting and a toolbar switch, Tables show (Names or Counts), draw a node as its name or as its name with its property and query index counts.
- The hover card lists a relation's ends and the table's properties with value type and required, up to eight.

**Failure oracle:**
- the list shows an index over another table or misses a count index;
- a node's count disagrees with the schema read or the engine's index list;
- a type check, unit test or file-size check fails.

**Decision:** properties are listed in the hover card, not drawn inside the node. The shared canvas draws one-line labels, and a node that grows a field list needs a different renderer; the ledger keeps that part open.

**Stop conditions:** none reached.

**Research decision:** none. No upstream source was read.

**Trace and debugging decision:** none.

## Verified for the record

*Changed:*
- `src/rrflow/client/query-indexes.ts`: `tableIndexes`, the indexes over one `family:kind` in the engine's order, count indexes included.
- `src/components/QueryIndexList/index.tsx` (new): the index list both definitions show.
- `src/features/explorer/components/TableDefinition.tsx`: lists the table's indexes from the cached storage read.
- `src/features/runtime/models/table-detail.tsx` and `schema-diagram.tsx`: the Schema view reads the storage view under the same key and passes the indexes on; the toolbar switches node content.
- `src/features/runtime/models/schema-graph.ts`: `nodeLabel`.
- `src/features/runtime/models/schema-hover.tsx` (new): the node hover card, moved out of the diagram so the diagram stays under the file-size limit.
- `src/shared/ui/graph/GraphCanvas.tsx` and `labels.ts`: `labelLength` prop; `canvasLabel` moved to `labels.ts`.
- `defaultDiagramNodeContent` setting: type, default (`summary`), preference row and its normalisation in the migrator.

*Tests:* `scripts/test-query-indexes.mjs` adds one test (an index list per table, count indexes included, other tables excluded); `scripts/test-schema-graph.mjs` adds one (name, counts, singular forms, an undeclared kind).

*Live RRD proof:* `rrd-proof/schema-indexes/proof.py` in the project's files, engine `72630086`. Three tables were declared by rrflowQL TABLE statements and four indexes were ensured, all `ok`. The engine's index list and schema read were passed to Connectome's own `tableIndexes`, `rowSource` and `nodeLabel`:
- `note` got its three indexes, including the count index;
- `cites` got one;
- `tag` got none;
- the labels were `note (3 properties, 3 indexes)`, `cites (1 property, 1 index)` and `tag (1 property, 0 indexes)`.

*Ledger:* "Show table definition" moves to native, and "Diagram node appearance modes" from engine support with no native UI to partial. "Diagram options and defaults" is reworded. Of 348:

| Status | Rows | Before |
| --- | --- | --- |
| Native | 165 | 164 |
| Partial | 56 | 56 |
| Engine support, no native UI | 14 | 15 |

160 are not yet native.

*Local verification (Linux):* `npm run check` passed (tsc, biome, every check and unit test in the script).

## Checks not run

- The render smoke tests (Playwright) were not run locally because the browsers are not installed here; CI runs them.
- No window capture of the diagram or the definition modal.
