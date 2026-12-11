# The 71 removed declarations: which features they belonged to, and where each is represented

**Status:** active landing evidence
**Owner:** the native RRFlow client work; the conversion ledger

## Change brief

**Baseline:** `main` at `630d1419` (pull request 164, the Access view).

**Why:** the owner, 2026-12-11: "resume authoring and ensuring that RRFLOW is properly natively in its own properly way covering all of these functions, and whatever of that 71 you deleted without having represented inside RRFLOW/Connectome". Pull request 161 (commit `72420bfd`) removed 71 declarations that no file used. About 21 of them were the last leftovers of features RRFlow has not replaced, and one of those features, the monitor view, had no row in the ledger.

**Current behaviour:** the ledger has 348 rows. The monitor view (metrics and logs of an instance) is in none of them, so nothing recorded that it is owed.

**Target:** every one of the 21 leftover declarations is traced to the ledger rows of its feature; a feature with no row gets rows.

## The 21, by feature

Read from `git show 72420bfd -- src/shared/types.tsx`.

| Feature | Declarations removed | Rows in the ledger | State on `main` |
|---|---|---|---|
| Authentication and access | `AuthState`, `AccessJwt`, `Permissions` | 24 rows, area "Authentication and access", plus the table, field and function permission rows | 7 native since pull request 164; the rest wait on engine operations (engine POAM-103) |
| Functions | `FunctionType` (`function` or `model`) | the Functions rows; "ML models: import, download, detail panel" | Functions native since pull request 163; the three model rows are missing on both sides |
| Mini embed | `MiniAppearance` | 5 embed rows and the mini query view | all wait on an engine a web page can reach |
| Tables and schema views | `SchemaMode`, `SourceMode`, `TableVariant`, `TableView` | "General: enforce schema", "Create table modal (Table / Relation / View)", "General: table type", "View tables are read-only", "Schema value-kind and table-type catalogues" | partial or waiting on the engine; a table defined as a stored query (a view) is not built |
| Migration | nine `Migration…` types | 8 migration rows | 5 not applicable (they diagnose moving the inherited database between its own versions), 1 native, 1 partial, 1 not applicable export |
| Monitor | `MonitorType`, `MonitorSeverity`, `Monitor` | none until this change | three rows added here: 1 partial, 2 the engine cannot do |

The other 50 declarations were helpers with no feature of their own (formatting, routing, event and theme helpers, two unused inputs).

## Verified for the record

*Changed:* `docs/inherited-capability-parity.json` (three rows in a new area, "Monitor"), `scripts/render-capability-parity.mjs` (the area's title), `docs/inherited-capability-parity.md` and `docs/native-client-requirement.json` (rendered).

*What the monitor view was:* read from the file names deleted by commit `1f34a3d4` and from `MetricPane/index.tsx` at its parent: a list of monitors for a hosted instance; a metrics pane with system, network and connections panels over a time range; a logs pane with a severity filter and a volume chart.

*Ledger:* 351 rows: 186 native, 59 partial, 71 the engine cannot do. The count of blocked rows rises by two because two owed capabilities are now written down, not because anything regressed.

*Checks:* `node scripts/render-capability-parity.mjs --check`, `node --test scripts/test-capability-parity.mjs` and `pnpm check` passed.

## Not done

- The three monitor rows are recorded, not built. Metrics over time and the process log each need an engine operation first.
- "SourceMode" (`schema` or `infer`) was traced to the schema rows by its name only; its use in the inherited client was not read.
- The migration rows stay "not applicable"; whether RRFlow needs its own check before an engine or storage-format upgrade is not decided here.
