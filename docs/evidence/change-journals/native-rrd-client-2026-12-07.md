# Remove the inherited vendor client from Connectome

**Status:** change journal, 2026-12-07, branch `claude/native-rrflow-client-20261207`
from `main` at `f5c45e58`. Owner direction, 2026-12-07: author the inherited vendor client's
uses as RRFlow code and take that client out of Connectome.

## Current and target behavior

Before: `src/vendor/rrflow-client.ts` re-exported the inherited vendor's JavaScript client as
`RRFlow`, and 39 files imported it. Seven inherited views (GraphQL, designer,
authentication, functions, parameters, documentation, 3.0 migration) ran the vendor's query language
through it at `/c/$connection/$view`, with an in-browser `mem`/`indxdb` sandbox and a
`/mini` embed. A connection held the vendor's sign-in fields (root, namespace,
database, record access, username, password). Four packages carried it: the vendor's
client, its WebAssembly engine, and its query-language WebAssembly parser (v2 and
v3); `graphql` and `cm6-graphql` served the GraphQL view.

After: none of that exists. The Query view and the Explorer already ran natively over
RRD through `src/rrflow/session.ts` and the Tauri client in `src-tauri/src/rrd`; they are
unchanged. A connection holds an RRD address (`http` or `https`) and a control-plane
bearer token. Signing in is RRD's own: the operator credential file the native process
reads (`src/features/runtime/session/session.tsx`). The connection address probe calls
RRD's public `GET /v1/health/live`.

## Mapping: what each inherited use served, and where it goes

| Inherited use | RRD operation that serves it | State |
| --- | --- | --- |
| Query console (vendor `query`) | `query-execute` `POST /v1/query` | Native already (Query view) |
| Table browse / explorer | `query-execute`, `data-schema-read` | Native already (Explorer) |
| Designer / table definitions | `data-schema-read` `POST /v1/data/schema`, schema write in `query-transaction-execute` | Owed: no native designer view yet |
| Data export / import | `query-export` `POST /v1/query/export`, `query-transaction-execute` | Export native in the runtime views; import owed |
| Authentication view (users, access) | none | Engine gap: RRD has API-key principals and session bearers only |
| Functions, parameters | none | Engine gap |
| GraphQL | none | Not an RRFlow surface |
| 3.0 migration, sandbox, mini embed | none | Vendor-only; removed |

Capabilities still owed stay in `docs/inherited-capability-parity.json`; this change
does not mark any of them native.

## Changed paths

- Removed: `src/vendor/`, `src/connection/`, `src/routes/c/`, `src/routes/mini/`, the
  seven inherited features, `src/providers/Designer/`, `src/shared/util/rrflowql/`,
  the sandbox, mini embed, namespace/database pickers, schema/dataset hooks, the
  inherited modals, `src/components/ConnectionDetails/authentication.tsx`, the
  GraphQL editor pieces, `patches/graphql@16.10.0.patch`, `tools/mini-embed.html`.
- Edited: `package.json`, `pnpm-lock.yaml`, `vite.config.ts` (no wasm, no mini entry),
  `src/shared/types.tsx` (`Authentication` is `{ protocol, hostname, token }`,
  `Protocol` is `http | https`), `src/shared/util/config/migrator.tsx` (narrows saved
  connections), `src/stores/database.tsx` (native state only), routing, commands,
  sidebar, toolbar, feature flags, constants, license report, file-size baseline,
  `docs/native-client-requirement.json` (0 inherited dependencies, 0 importers).

## Commands and results

- `node_modules/.bin/tsc --noEmit`: 0 errors (baseline before the change: 0).
- `pnpm run check` (all 42 steps run one by one with `node_modules/.bin` on `PATH`):
  42 passed. `biome check .`: 0 errors, 6 warnings, all in files this change does not
  touch.
- `vite build`: passed. `dist/` has no `.wasm` file and no string naming the vendor.
- `pnpm install`: removed the six packages named above; `pnpm-lock.yaml` has no
  match for the vendor's name or `graphql`.
- Live RRD (engine `rrflow-development` `main` `a724c89`, debug build): a standard
  library script installed a fresh project, served it on loopback and sent the same
  RRD envelopes the native client sends. Health-live 200; session-create with a wrong
  credential 401 `unauthenticated`; with the operator credential 200, principal
  `local-operator`; `data-schema-read` 200; an rrflowQL transaction
  (`BEGIN; MUTATE $schema; MUTATE $first; MUTATE $second; MUTATE $edge; COMMIT;`)
  committed at cursor 6; five rrflowQL reads returned 2, 1, 1, 0 (valid time 50,
  before the records' valid_from 100) and 2 rows; `SELECT * FROM nowhere` refused
  with a parse error; session-close 200; a query on the closed session 412.

## Not run, and why

- `cargo` checks and the live-RRD tests in `src-tauri/src/rrd/client/process.rs`
  (`--ignored`): this machine has no `webkit2gtk-4.1`, `gtk+-3.0` or `libsoup-3.0`,
  and installing them needs the owner's yes. No Rust file changed.
- `pnpm test:smoke` (Playwright): no browser is installed here, for the same reason.
  The smoke specs reference none of the removed views.
- Node is v22 here; `package.json` asks for 24.22 or later.

## Remaining gaps (not faked)

- RRD has no record users or password accounts; the owner's 2026-12-07 direction says
  RRFlow has logins and passwords. The sign-in Connectome can offer today is RRD's
  API-key principal (operator credential file) plus session bearer.
- No native designer, functions, parameters or import views yet; see the mapping.
- The browser build has no RRD path by design: credentials stay in the native process.

## Increment 2, 2026-12-08: native schema diagram

Coordinator direction: build the missing features most-used first, against RRD's
real API, and list what RRD lacks rather than fake it. The designer area had 21
rows with an engine operation and no native screen, the largest such group.

- Added `src/features/runtime/models/schema-graph.ts` (pure: tables to nodes,
  relation `from`/`to` and event subjects to links, undeclared kinds flagged,
  property rows, the table's definition in the engine's JSON shape) and
  `schema-diagram.tsx` (the diagram on `GraphCanvas`, find-a-table, whole schema
  or selected-and-linked, warnings with a hover list, table detail with
  constraints, properties and a copyable definition). `schema-view.tsx` puts it
  beside the existing table browser; the Schema route opens on it. It reads only
  `data-schema-read` through the existing `rrd_schema` command; no Rust changed.
- `scripts/test-schema-graph.mjs`: 6 tests, all pass; added to `pnpm check`.
- Ledger: 4 designer rows moved to native (diagram, relation edges, warnings,
  focus), 3 to partial (navigation, empty state, menu entry), the definition row
  stays partial. Not native: 240 to 236 of 348.
- Checks: 43 commands pass (the 42 plus the new test); `vite build` passes.
- Live RRD (engine `main` `a724c89`): a schema with a document `note`, a relation
  `cites` from `note` to `note` and an undeclared `source`, and an event `edited`
  about `note`, written with `MUTATE $schema`, committed at revision 2. The
  diagram model, run on that read reshaped exactly as `rrd_schema` does, gives 7
  nodes (including the 3 engine-owned tables and `source` as undeclared), 6
  links and 1 warning. Finding: the engine accepted a relation ending at an
  undeclared kind, so the diagram's warning is the only signal.
- Not run: the diagram in a window (the Tauri shell needs `webkit2gtk-4.1`).

Still owed in this area, with what RRD lacks:

- Table and field editing (create table, fields, mode, save/apply): the native
  preview and commit path already takes `put_schema`
  (`src-tauri/src/rrd/view/effect.rs`, used by the process test in
  `src-tauri/src/rrd/client/process/values.rs`), but `put_schema` replaces the
  whole registry and `rrd_schema` returns only a reshaped, 256-table view without
  domains, organisation or the migration text. An editor that writes from that
  view could drop what it cannot see, so `rrd_schema` must pass the full
  registry first; that is a `src-tauri` change, which cannot be compiled here.
- Indexes, domains and tags in the definition: `rrd_schema` drops them.
- Remove or clear a table, table and field permissions, defaults, assertions,
  events/triggers, per-field flags: RRD has no operation for them.

## Increment 3, 2026-12-08: native file import

The import area had 5 rows with an engine operation and no native screen; every
one is buildable on `previewChange` and `commitChange` with no Rust change.

- `src/features/runtime/import/plan.ts` (pure): reads CSV (papaparse, headers),
  a JSON array or single object, and NDJSON/JSONL, listing unreadable lines;
  turns each row into one `put_record` or `put_relation` with typed values
  (`cellValue`: text through `parseValue`, list and map text as JSON, JSON values
  through `toQueryValue`); refuses in the client, by row, an id that is not
  canonical, a missing or repeated id, a bad cell or a bad relation end; cuts
  the rest into changes of 256 (never past 4096).
- `src/features/runtime/import/run.ts` (pure): previews and commits each change
  as previewed, discards a refused preview, and retries a refused change one row
  at a time so the good rows land and each refusal names its row.
- `src/features/runtime/import/import-view.tsx`: the "Import rows" tab of the
  Schema view. Table from `rrd_schema`, file, id column, from/to kind and column
  for a relation, per-column write and type (suggested from the schema, else the
  first row), empty cells left out by default, the plan's counts and client
  refusals, progress, then rows written, changes, last cursor and every refusal.
- `scripts/test-import-plan.mjs`: 8 tests, all pass; added to `pnpm check`.
- Live RRD (engine `main` `a724c89`, debug build): Connectome's own `plan.ts` and
  `run.ts` ran under Node against the daemon, with only the Tauri bridge
  replaced by the same begin, preview and commit routes the native process uses.
  Schema: `note` (title required, unique) and `cites` note to note (unique pair).
  - `notes.csv`, 6 rows in changes of 2: row 4 refused in the client (id `Bad Id`
    not canonical); change [3, 5] refused by the engine, retried row by row: row
    3 written, row 5 refused ("title is not unique for overlapping validity
    windows"); 4 rows written. Read back: alpha, beta, epsilon, gamma.
  - `cites.ndjson`, 4 rows in one change: refused, retried: c1 and c2 written,
    c3 refused (endpoint `note/nobody`), c4 refused (repeated pair). Read back:
    c1, c2.
  - Evidence: `connectome-native-client/rrd-proof/import/` in the project folder
    (inputs, driver, `evidence.json`); it holds no credential.
- Ledger: JSON/NDJSON, relationships and partial-failure reporting to native;
  CSV and the menu entry to partial; type conversion stays engine-cannot.
  Not native: 236 to 233 of 348.
- Not run: the view in a window (no `webkit2gtk-4.1`).

Engine findings from the run, for the engine's POA&M, not fixed here:

- Every data refusal arrives as `Query("...")`, a Rust debug format, in the
  error message.
- A relation to a record that never existed is refused with "endpoint deletion
  requires CASCADE or an explicit atomic relation retirement", which describes a
  deletion that did not happen.
- A unique-property violation is found at commit, not at preview, so a preview
  shows a change the commit will refuse.

Still owed for import: a delimiter and no-header choice for CSV, importing into
a table the schema does not declare (waits on the full registry in
`rrd_schema`), a per-column warning for lossy types, and a palette command.

## Increment 4, 2026-12-08: native Backups view

`session.ts` already had `backups`, `createBackup` and `restoreBackup` over
`rrd_backups`, `rrd_backup_create` and `rrd_backup_restore`, with no view.

- `src/features/runtime/backups/backups-view.tsx` and the route
  `src/routes/runtime/$id/system/backups.tsx` (System > Backups, menu order 10;
  `routeTree.gen.ts` regenerated by the build): the catalogue newest first, with
  an archive-verification switch, revision and digest; each backup's label,
  time, commits, mutations, payload size, cursor and per-family coverage; a new
  backup with the label checked as the native process checks it; a restore with
  a confirmation that says the running engram is not replaced, then the
  restore's id, commit count and whether it reopened.
- Live RRD (engine `main` `a724c89`), with the payloads the native process sends
  (`src-tauri/src/rrd/client/backup.rs`): empty list; one record written; backup
  created (the engine appended `--af76a3f0cd7a4c7d` to the label); a label with
  a space refused; list with archives verified; restore `restore-666ddeacf7a2e8df`
  reopened; the same restore again answered as a replay; the engram still
  answered a query after it. Coverage: claims, typed runtime, catalogues,
  installed control and object payloads included; projections rebuilt on
  restore; invocation telemetry and snapshot leases not included. Evidence:
  `connectome-native-client/rrd-proof/backups/`, no credential in it.
- Ledger: the migration export hand-off row to partial (whole-instance backup is
  native; a portable or selective dump is an engine gap); two rows' text
  updated. Not native stays 233 of 348.
- Not run: the view in a window (no `webkit2gtk-4.1`).

Engine finding: contract refusals arrive as `Contract("...")`, the same debug
wrapping as `Query("...")`.

## Increment 5, 2026-12-08: Explorer sorts through the engine

The ledger said rrflowQL has no ORDER BY (three rows). The parser at engine
`main` `a724c89` has `ORDER BY` (`rrflow/ql/src/syntax/parser.rs`), and a live
run confirmed it, so the Explorer's sort no longer has to stop at the rows read.

- `src/features/explorer/services/row-query.ts`: `tableRowsQuery` takes an
  optional order and writes `PROJECT * ORDER BY <field> [DESC] LIMIT n`;
  `engineOrders` says whether the engine can order by a column (a built-in
  field or a declared property, and a plain name).
- `useTableRows` puts the order in the read and its cache key; `ExplorerPane`
  sends the sort to the engine when it can and sorts the rows read otherwise;
  the read line says which order the first 1,000 rows are in.
- `scripts/test-explorer.mjs`: one new test (12 pass).
- Live RRD: the Explorer's own query strings, `ORDER BY title`,
  `ORDER BY stars DESC`, and `WHERE stars > 1 ... ORDER BY valid_from DESC`,
  returned rows in the right order; `ORDER BY free` on a schemaless table's
  undeclared property was refused ("field is not present in the selected
  source"), which is why such sorts stay on the rows read. Evidence:
  `connectome-native-client/rrd-proof/explorer-order/`.
- Ledger: data-table sorting from engine-cannot to partial; column sorting
  stays partial with new text; the rrflowQL expressiveness row flagged for a
  full re-read (the parser also has `OFFSET`, `GROUP`, `NEAREST`, `EACH`, not
  run here). Not native stays 233; engine-cannot 93 to 92.

## Increment 6, 2026-12-08: table designer over rrflowQL TABLE and DROP TABLE

The ledger said there was no drop-table operation and no native schema editor.
Engine `main` `a724c89` already has rrflowQL schema statements in transaction
programs (`rrflow/ql/src/syntax/schema.rs`, commit `ac84f54`): `TABLE <name>
<model> [FROM .. TO ..] (<field> <type> [REQUIRED] [UNIQUE], ..) [UNIQUE PAIR]
[MAX OUT n] [MAX IN n] [OPEN]` and `DROP TABLE <name>`, served as
`query-transaction-execute` (`POST /v1/query/transactions`). Connectome had no
command for it.

- `src-tauri/src/rrd/client/program.rs` (new): `rrd_query_program` runs one
  program through `rrd_client::execute_query_transaction`. It first discards
  a pending previewed change (`release_pending_change`, new in
  `transaction.rs`), because both use the session's one transaction, and holds
  that slot until the program ends. A lost reply says to read the schema
  instead of claiming an outcome. Registered in `src/main.rs` and `src/rrd.rs`.
- `src/rrflow/session.ts`: `queryProgram(program, bindings)` and
  `RrdQueryProgramResult`.
- `src/features/runtime/designer/program.ts` (new): statements in the engine's
  canonical spelling; `draftProblems` mirrors the parser's rules;
  `draftFromTable` restates a served table, and refuses one holding a setting
  a `TABLE` statement cannot say (engine-owned, schemaless, table-level
  properties, event table, a relation delete rule), because saving would drop
  it; `liveRowChecks` names what the engine will check against rows.
- `designer-view.tsx`, `table-editor.tsx` (new): Schema > Design tables. New
  table, Edit, Drop (typed-name confirmation), Check (`CANCEL`) and Save
  (`COMMIT`), each showing the program sent and the engine's canonical
  program or refusal.
- `scripts/test-table-designer.mjs` (new, 6 pass): statements equal the
  canonical programs the live RRD returned; served tables restate exactly.

Verification:

- The Rust side now type-checks here: `cargo check --tests` and
  `cargo clippy --tests -- -D warnings` pass in `src-tauri` with stand-in
  `pkg-config` files for the missing GTK/WebKit libraries (`PKG_CONFIG_PATH`
  pointing at empty `.pc` files). Nothing is linked, so the Rust unit tests in
  `program.rs` type-check but were not run, and no window was opened.
- All 44 `check` commands pass; `vite build` passes.
- Live RRD (`a724c89`, debug), the same wire calls the command makes:
  defined `note` (document) and `cites` (graph_relation) in one program;
  dropped an empty table; added an optional field to a table holding rows.
  Refused while rows did not fit, with nothing changed: a retype, a new
  required field, a required flag on an existing field, `UNIQUE` on
  duplicate values, removing a held field from a closed table, closing a
  table holding an undeclared field, and dropping a table that holds a row.
  Unknown type `datetime` refused at parse. Evidence:
  `connectome-native-client/rrd-proof/table-designer/`.

Engine findings (not fixed here, engine work):

- `CANCEL` does not check live rows: a retype `COMMIT` refused passed under
  `CANCEL`. The designer's Check says it is a form check only.
- Dropping a table that holds a live row is refused with "Record table type
  note is not registered in the catalogue", which misstates the reason.
- `DROP TABLE` of a table a relation names commits and leaves the relation
  naming the dropped table.
- A program refused for `DROP TABLE <unknown>` leaves the session's
  transaction slot held: the next program on that session got
  `TransactionQuota` (429). Parse refusals and live-row refusals did not.
  The designer offers Drop only for tables in the schema.
- Event tables, and 8 of the 15 models, have no `TABLE` statement.

Ledger: 11 rows changed (designer 8, explorer 2, query studio 1). Not native
stays 233 of 348; partial 55 to 63, engine-has-it 78 to 73, engine-cannot 92
to 89.

## Increment 7, 2026-12-08: Explorer counts every row and pages past 1,000

Owning outcome: the Explorer reaches every row of a table, not the first
1,000, and shows the engine's exact count.

Starting revision: `a7fe9eef`.

Changed:

- `src/features/explorer/services/row-query.ts`: `tableRowsQuery` takes an
  `offset` and adds `OFFSET`; new `tableCountQuery` (`PROJECT COUNT(*)`, with
  the filter, no LIMIT, OFFSET or ORDER BY), `readCount` (the typed `count`
  total, never a guess) and `windowStart` (1,000-row windows; every page size
  divides it).
- `src/features/explorer/hooks/useTableRows.ts`: the row read takes the
  window offset; new `useTableCount`.
- `src/features/explorer/components/ExplorerPane.tsx`: pages over the count;
  each page reads the window that holds it; if the engine refuses the count,
  the header falls back to the rows read with `+` and the refusal; a sort the
  engine cannot run says which rows it orders.
- `src/features/explorer/components/TableSummary.tsx`: says when a window hit
  the engine's output limit and which rows it holds.
- `src/features/explorer/hooks/useRecordActions.tsx`: Clear table counts
  first, refuses above 4,096 with the count, and reads every row in windows.
- `scripts/test-explorer.mjs`: 3 new tests; the expected strings are the
  queries the live RRD answered.

Verification:

- `node --experimental-strip-types --test scripts/test-explorer.mjs`: 15 pass.
- All 44 `check` commands pass; `vite build` passes.
- Live RRD (`a724c89`, debug), 2,500 rows written as 10 programs of 250
  (a program takes at most 256 bindings): `COUNT(*)` 2,500; with
  `WHERE tag = "odd"` 1,250; `ORDER BY n LIMIT 1000 OFFSET 0`, `1000`,
  `2000` returned rows 0-999, 1000-1999, 2000-2499;
  `ORDER BY n DESC LIMIT 5 OFFSET 2497` returned 2, 1, 0; `COUNT(*) LIMIT 5`
  refused at parse. Evidence:
  `connectome-native-client/rrd-proof/explorer-paging/`.
- Not run: the Explorer in a window (no webkit); Clear table end to end.

Engine findings (not fixed here):

- `LIMIT 5000` returned 1,873 rows with `truncated: true` at 524,267 output
  bytes: the output cap, not the LIMIT, bounds a read.
- Every window decoded all 5,000 version keys of the table whatever its
  OFFSET (and so did `COUNT(*)`): paging and counting cost a full scan.
- A transaction program takes at most 256 mutation bindings.

Ledger: Pagination and Row count partial to native; Clear table, Column
sorting, Selection menu and Query language expressiveness texts updated. Not
native 233 to 231 of 348; native 91 to 93, partial 63 to 61.

## Increment 8, 2026-12-08: palette and menu entries for the native views

Starting revision: `a15b5c67`.

Changed:

- `src/providers/Commands/project-commands.tsx` (new): a Project group while a
  project is open: Explore table records, Open schema diagram, Design tables
  (aliases New, Create and Drop table), Import rows from a file (aliases
  Import CSV and Import JSON), Back up or restore the instance (aliases
  Backups and Restore). `commands.tsx` adds the group; the split keeps it
  under the 400-line gate.
- `src/routes/runtime/$id/knowledge/models.tsx`: `tab` and `table` search
  values, validated; `src/features/runtime/models/schema-view.tsx` follows
  the tab and passes the table on.
- `src/features/runtime/designer/designer-view.tsx`: opens the named table in
  the editor once the schema is read, when it can be edited.
- `src/features/explorer/components/ExplorerView.tsx`: the table menu's
  "Design table".

Verification: all 44 `check` commands pass; `vite build` passes. Not run: the
palette or menus in a window (no webkit).

Ledger: gap text for Open table designer drawer, Designer palette entries,
and Connection-menu entry points; no status change.

## Increment 9, 2026-12-08: export a table, and edits on larger instances

Starting revision: `2610a33e`.

Changed:

- `src/features/explorer/services/read-table.ts` (new): `countTable` asks the
  engine for `PROJECT COUNT(*)`; `readTable` reads every row in 1,000-row
  `OFFSET` windows at one valid time until the count is reached or a window
  comes back empty.
- `src/features/explorer/services/table-export.ts` (new): one row per line
  (NDJSON), one array (JSON) or CSV with a union of columns, nested values as
  JSON. `id` comes first, and `from_id` and `to_id` for relations, the columns
  Import rows looks for.
- `src/features/explorer/hooks/useTableExport.ts` (new) and
  `ExplorerView.tsx`: Export table (as NDJSON, JSON or CSV) and Import rows
  in the table menu. `import-view.tsx` and `schema-view.tsx` open the import
  on the table named in the route.
- `useRecordActions.tsx`: Clear table reads through `read-table.ts`.
- `src-tauri/src/rrd/client/transaction.rs`: the change preview's storage-key
  budget is the contract maximum, `MAX_DATA_SNAPSHOT_STORAGE_KEYS`
  (1,000,000), not 10,000. Reason below.
- `scripts/render-capability-parity.mjs` (new): renders the parity Markdown
  from its JSON, so totals, area counts and section headings come from the
  rows. The first render showed the Explorer's Native and Partial headings
  still at 25 and 13 after increment 7 changed the rows to 27 and 11; every
  other line was unchanged.
- `scripts/test-explorer.mjs`: export rows for a record and a relation, and
  each format parsed and planned by the import code.

Live proof on the engine at `a724c89`, debug build
(`rrd-proof/table-export`, `rrd-proof/preview-budget` in the project
folder; no credentials kept):

- 1,200 records and 300 relations were written, then exported by Connectome's
  own `read-table.ts` and `table-export.ts` and imported by its own `plan.ts`
  and `run.ts` into empty tables. The count read 1,200 in two windows
  (1,000 and 200). Both copies compared row by row with the originals:
  identical.
- The first run of that proof refused the import at row 1,025 with
  `runtime versioned read exceeded key budget 10000: observed 10001`. A
  second proof wrote rows and previewed a one-row change each time. With
  the old 10,000-key budget, a one-row change to an empty table was refused
  once another table held 3,000 rows, and accepted at 2,000. With 1,000,000
  it was accepted at every size tried (up to 4,000 rows). The preview round
  trip grew from 175 ms at 1,000 rows to 560 ms at 4,000. The engine reads
  every table in the data scope to build a preview
  (`db/src/repository/runtime/commits.rs`, `preview_data_snapshot`,
  `RuntimeVersionedSource::all()`), about 3 to 4 storage keys per row. So
  before this change, every edit, delete and import in Connectome failed on
  any instance past about 3,000 rows. Raising the budget moves that wall to a
  few hundred thousand rows; it does not remove it. The engine fix (bound a
  preview to the rows it touches) is listed in
  `rrd-endpoints-needed.md` in the project folder.

Verification: listed with the commit.

Ledger: Import database / Export database entries, engine cannot to partial;
Export database: choose tables, engine has it to partial. Gap text for
Export database: whole-database dump, Connection-menu entry points and Bulk
delete. Not native stays 231 of 348; partial 61 to 63, engine has it 73 to
72, engine cannot 89 to 88.

## Increment 10, 2026-12-08: transaction programs from the Query editor

Starting revision: `ff89afb8`.

Changed:

- `src/editor/rrflowql/engine/script.ts`: from a query that reads `BEGIN`
  through the next that reads `COMMIT` or `CANCEL` (any case), the script's
  queries are joined into one, marked `program`, with its separators put
  back and its notes blanked, so an engine offset in the program is the same
  offset from the program's start in the editor. A program with no end runs
  to the end of the script and the engine says what is missing.
- `src/features/query/services/program.ts` (new): the `MUTATE $name` names
  and their mutations from the Variables JSON, refused before sending when
  one is missing or not an object.
- `src/features/query/services/execute.ts`: a program is sent whole through
  `queryProgram`; in Live mode it is refused with the reason. A committed
  program refreshes the schema reads (`workbench/query.tsx`,
  `useQueryWorkspace.ts`).
- Results (`state/results.ts`, `RunSummary.tsx`, `preview.ts`,
  `CombinedPreview.tsx`, `IndividualPreview.tsx`, `TablePreview.tsx`,
  `GraphPreview.tsx`): a program shows committed or aborted, its mutation
  count, its change-log cursors and its canonical program, and says it
  returns no rows.
- `services/format.ts`: Format leaves a program as written.
- Tests: two in `test-rrflowql-script.mjs` (joining, offsets, CANCEL, no
  end), one in `test-query-view.mjs` (bindings).

Live proof on the engine at `a724c89` (`rrd-proof/query-programs`): one
script through Connectome's `readScript` and `programBindings`, sent as the
native commands send it. A program defined `note` and wrote two rows
(committed, 3 mutations, cursors 3 to 5), including a title holding `;`; the
next query read both rows back; a `CANCEL` program came back aborted and the
read after it still held two rows; a missing binding was refused before
sending; `BEGIN; PROJECT *; COMMIT;` was refused by the engine at byte 7,
the place of `PROJECT`.

Ledger: Writing data and schema from the query editor, engine has it to
partial (the binding JSON is typed by hand). Not native stays 231 of 348;
partial 63 to 64, engine has it 72 to 71.

## Increment 11, 2026-12-08: field-name completion in the Query editor

Before: after `WHERE`, `PROJECT` or `ON` the editor offered nothing; the
author had to know each table's fields.

After: the editor offers each source's fields after `WHERE`, `AND`, `OR`,
`NOT`, `PROJECT`, `ORDER BY`, `ON`, a comma or `(`, taken from the sources
the query (only the one the cursor is in) names with `FROM` or `JOIN`.

- `src/rrflow/client/query-parameters.ts`: `sourceProperties` lists, per
  `family:kind`, the family's own fields (record: id, kind, valid_from,
  valid_to; relation and traverse add from_kind, from_id, to_kind, to_id),
  then the properties the schema read declares for that family's slot, or
  the table's own properties where the slot is empty.
- `src/editor/rrflowql/codemirror/complete.ts`: `fieldsAt` (pure) and
  `rrflowqlFieldCompletion`, exported from `codemirror/index.ts`.
- `src/features/query/components/QueryPane.tsx`: reads `client.schema()`
  under the shared `["rrd-schema", sessionKey]` key and adds the completion.
- Tests: one in `test-query-parameters.mjs`, one in
  `test-rrflowql-script.mjs` (trigger words, JOIN, only the current query,
  no source, a word that ends in `and`).

Live proof on the engine at `a724c89` (`rrd-proof/field-completion`): a
program defined `note` (document: title string required, rank integer) and
`cites` (graph_relation note to note: weight decimal); the schema read,
reshaped as `rrd_schema` reshapes it, went through Connectome's own
`sourceProperties` and `fieldsAt`. In all five cases the picked field was
offered. Three queries ran (`PROJECT id, title`, `ORDER BY valid_from`,
`PROJECT from_id`). Two were refused for their literal, not the field: `WHERE
rank > 0` (the engine reads `0` as unsigned against an integer property,
POAM-102's root) and `WHERE weight > 0.5` (a decimal literal does not parse).
Both are listed for the engine in the project folder's
`rrd-endpoints-needed.md`.

Ledger: Table/kind name autocompletion, partial to native. Re-read and
corrected: Query variable autocompletion and variable discovery, engine has
it to native (parameters reach `rrd_query`; variables pane, `$` completion
and infer exist). Not native 231 to 229 of 348.

Checks: the 45 `check` commands and `vite build` pass. Not run: the Tauri
window (webkit2gtk is not installed here).

## Increment 12, 2026-12-08: the whole database as one file

Before: a database could leave an instance only one table at a time
(Explorer > Export table) or as a whole-instance backup, which restores to
its own root and not into a running instance. The ledger row "Export
database: whole-database dump to file" read engine cannot do it.

After: Schema view > Database file saves and restores the whole database as
one NDJSON file, reached also from the palette ("Save or restore the
database as a file") and the Explorer's table list.

- `src/features/runtime/dump/database-dump.ts` (new, pure): which tables a
  dump holds (records' tables before relations'; `rrflow-` tables and models
  Connectome cannot read as rows left out with the reason), the schema as one
  program of `TABLE` statements built with the designer's `tableStatement`,
  one line per row with every property as the engine typed it, reading the
  file back, and the writes a restore sends (`writeValue` keeps numbers
  exact or refuses the row).
- `src/features/runtime/dump/run-dump.ts` (new): `exportDatabase` counts and
  reads each table at one valid time; `restoreDatabase` runs the program and
  then each table through the Import rows tab's `runImport`. A refused or
  aborted program stops the restore.
- `src/features/runtime/dump/dump-view.tsx` (new): the tab. Restore shows each
  table, whether its statement creates it or replaces a definition this
  database already has (a box must be ticked for the latter), and every
  refusal by row.
- `src/rrflow/client/row-query.ts`, `read-table.ts`: moved from
  `src/features/explorer/services/`, since two features now read whole
  tables and a feature may not import another. Imports updated; no change in
  behaviour.
- `models/schema-view.tsx` (tab `file`), `providers/Commands/project-commands.tsx`,
  `explorer/components/ExplorerView.tsx` (entry under the table list).
- Tests: `scripts/test-database-dump.mjs` (4), added to `check`.

Live proof on two fresh instances, engine at `a724c89`
(`rrd-proof/database-dump`): instance A got `note` (title string required
unique, rank integer, score decimal, meta map, tags list) with 1,500 rows and
`cites` (graph_relation, weight decimal, unique pair) with 400 rows. Connectome's
own `exportDatabase` wrote A in 2.1 s (627 KB); `restoreDatabase` into the
empty B committed the program and 1,900 rows in 8 changes in 2.6 s with no
refusal. Every row of both tables read from A and B was identical apart from
valid times, and both definitions were identical. A second restore into B
replaced the definitions and rewrote all 1,900 rows. The engine's output
budget cut the first 1,000-row read to 982 rows; `readTable` continues from
where a window stops, so nothing was lost.

Ledger: Import database / Export database entries, partial to native; Export
database whole-database dump, engine cannot to partial (no history, no
event, series, geo, vector or claim rows); connection-menu entry points and
the export-request row re-read. Not native 229 to 228 of 348.

Checks: the 46 `check` commands and `vite build` pass. Not run: the Tauri
window (webkit2gtk is not installed here).

## Increment 13, 2026-12-08: saved connections edited, copied and removed natively

Before: a saved runtime profile could be set up only on the create page. The
Edit connection modal still rendered the inherited address and sign-in
components (WS, WSS, Memory, IndexedDB; Root, Namespace, Database, Record,
Token), so the expected instance, SSH host, credential file and project
folder could not be changed after creation. A pasted full address was not
split, the plain-HTTP-only-to-loopback rule was stated in text and refused
only when the project opened, and nothing asked the engine before Save.
Duplicate copied the query history and saved nothing until the next
debounced write; the Connections page had no edit, copy or remove.

After:

- `src/rrflow/client/runtime-profile.ts` (new, pure): the native client's own
  rules before Save, mirrored from `src-tauri/src/rrd/transport.rs`
  (`rrd_origin`) and `ssh_forward.rs` (`validate_host`,
  `ForwardTarget::parse`): `splitEndpoint`, `endpointProblem`,
  `isLoopbackHost`, `loopbackTls`, `sshProblem`, `profileProblems`,
  `reachChanged`, `copyName`, `duplicateProfile`.
- `src/components/ConnectionDetails/runtime.tsx` (new):
  `RuntimeEndpointDetails`, shared by the create page and the edit modal:
  HTTP on this machine / HTTPS, host with pasted-address splitting, inline
  rule, an SSL notice with Switch to HTTP, a live probe 500 ms after typing
  stops (`RrdRuntimeClient.handshake`: Reachable with instance, version and
  protocol, or Not reachable / Refused with the engine's reason; no probe
  and no SSH process for a profile with an SSH host), expected instance, SSH
  host, credential file and project folder.
- `src/modals/edit-connection.tsx`: re-authored to the RRD profile. Save is
  disabled with each reason listed, is durable (put back if it cannot be
  saved), and closes the native session open to the old engine when the
  endpoint, expected instance or SSH host changed.
- `src/components/ActionBar/connection-actions.tsx` (new):
  `duplicateConnection` (new id, free name, empty history, saved at once),
  `removeProfile` and `useConnectionRemoval` (the last profile of a project
  Connectome manages removes the project with the manager's statement; any
  other profile is removed alone after its own session closes).
- `src/features/runtime/connections/connections-view.tsx`: a menu on every
  row with Edit, Duplicate and Remove. `overview/content/connection.tsx`
  uses the same actions. `create-connection/index.tsx` uses the shared
  fields and `profileProblems`; its `isConnectionValid` fallback is gone.
- Tests: `scripts/test-runtime-profile.mjs` (7; the SSH and endpoint cases
  copy the native client's own Rust test cases), added to `check`.

Live proof on two fresh instances, engine at `a724c89`
(`rrd-proof/saved-connections`, 8 of 8): Connectome's
own rules and its own `RrdRuntimeClient` handshake, bundled with esbuild,
walked one profile through the edits the modal makes. The saved profile
reached A; the endpoint edited to B while still expecting A was refused
("RRD instance mismatch"); the expected instance edited to B reached B; a
rename left the engine unchanged (`reachChanged` false); plain HTTP to
another machine and an SSH host with a `localhost` endpoint were refused
before Save; a port with no engine was not reachable; the duplicate got a new
id and the name "Atlas renamed copy" and reached B.

Not proven: the session close on Save, which needs the desktop app (Tauri;
webkit2gtk is not installed here), and the modal and menus clicked in a
browser (type-checked and built only).

Ledger: Edit, duplicate and delete a saved connection, missing to native;
SSL notice, missing to native; Edit a saved connection, Protocol selection
and endpoint entry, and Live reachability probe, engine has it to native;
Connection credential validation before save, Create a connection, and
Protocol list and address field behaviour, partial to native. Not native 228
to 220 of 348.

Checks: the 47 `check` commands and `vite build` pass. Not run: the Tauri
window.

## Increment 14, 2026-12-08: any graph saved as a PNG or SVG picture

Owning row: Export diagram as PNG or SVG (engine has it, no native UI). The
Graph result mode listed "No image export" as a gap.

Changed:

- `src/shared/ui/graph/snapshot.ts` (new, pure apart from `svgToPng`):
  `graphSvg` draws nodes, edges (straight or curved, arrows that stop at the
  target's rim when directed, self-loops), a title and the legend from the
  canvas's own positions; the frame follows the node bounds, so a drawing far
  from the origin is framed the same; labels go on the 150 largest nodes.
  `svgToPng` rasterizes in the browser at twice the size, capped at 16,000
  pixels a side.
- `src/shared/ui/graph/live-layout.ts`: `layoutGraph` (circular start, then
  ForceAtlas2 for 300 iterations with Barnes-Hut over 500 nodes), moved out
  of `GraphCanvas.tsx` so the picture and the canvas use one layout.
- `src/shared/ui/graph/SnapshotMenu.tsx` (new): the "Save as image" menu
  with Save as PNG and Save as SVG, written through `adapter.saveFile`; a
  failed save is reported, not dropped.
- `src/shared/ui/graph/GraphCanvas.tsx`: draws the picture from its own
  layout and shows the menu; a `snapshotName` prop names the file; `directed`
  now defaults to undirected. The file is 628 lines, down from 633 (the
  file-size gate lets a file over the limit only shrink). The six graphs that use the canvas pass their name:
  similarity map, workbench graph, neighbourhood, record graph, schema and
  query result graph.
- Tests: `scripts/test-graph-snapshot.mjs` (8, including 200,000 nodes with
  no stack overflow and framing independent of the origin), added to `check`.

Live proof (`rrd-proof/graph-picture`): a fresh instance, engine at
`a724c89`, given 14 tables by one rrflowQL TABLE program; `/v1/data/schema`
read back 17 tables (the 14 and three system tables); Connectome's own
`schemaGraph`, `layoutGraph` and `graphSvg`, bundled with esbuild, drew 17 of
17 nodes and 16 of 16 edges, all 17 labelled, 1032 by 924, 4,448 bytes, in
6 ms. The SVG parses as XML and its 19 text elements are the 17 table names
and the two legend rows.

Not proven: the PNG, which needs a browser canvas; no SVG rasterizer is
installed here, and installing one was not allowed. The menu was not clicked
in a browser (type-checked and built only).

Ledger: Export diagram as PNG or SVG, engine has it to native; the Graph
result mode's gap now names only pause. Not native 220 to 219 of 348.

Checks: the 48 `check` commands and `vite build` pass. Not run: the Tauri
window, and the PNG in a browser.

## Increment 15, 2026-12-08: dead inherited code removed, stale rows corrected

Found by bundling `src/startup/connectome.tsx` with esbuild and listing the
`src` files its metafile never reaches, then searching every remaining file
under `src` and `scripts` for an import of each.

Deleted, 25 files and 1,740 lines that nothing imported, with the six
stylesheets beside them: the inherited driver list (it drew the inherited
logo), the inherited changelog and documentation modals and their changelog
reader, the version constants for the inherited 2.0 and 3.0
(`config/versions.tsx`) and the dataset-URL helper that used them
(`text/language.tsx`), the save box and its hooks, the hover icon, the policy
hook, the colour helpers, and nine unused components (BetaBadge,
BrutalistButton, FancyRadio, FloatingButton, HighlightedText, PropertyValue,
RadioSelect, Tile, the placeholder feature).

Fixed, controls that did nothing: the palette's "View release changelogs",
"Download Desktop App" and "Search documentation for:" dispatched intents
nothing handled; they are removed, with the toolbar's "See what's new"
button, its store state and its feature flag. The desktop File menu's
"Import Database" and "Export Database" named commands that do not exist;
they now run "Import rows from a file" and "Save or restore the database as
a file". Twelve intents that nothing dispatched or handled are out of the
registry.

Corrected rows (each re-read against the code, not the earlier text): Query
execution plumbing (parameters reach the engine through `with_parameters`;
the "hard-coded Default::default()" text described code that is gone), Build
and dependency footprint (the packages and vendor module are gone), and four
rows that described the removed query lab (history, live queries, run
selection, durations), now pointing at the Query view.

Live check of what a user can write, engine `a724c89`
(`rrd-proof/expressiveness`, 15 queries on 12 rows): OR, NOT and IN on
strings, GROUP BY with SUM, COUNT, AVG, MIN, MAX and aliases, aggregates
without GROUP BY, ORDER BY with OFFSET and LIMIT, JOIN and a graph walk ran
with the right rows. Refused: `WHERE rank = 1` on an integer field (a bare
number is read as unsigned), HAVING, subqueries, computed projections,
function calls, a comment inside one query, LEFT JOIN.

Ledger: not native 219 to 214 of 348.

## Increment 16, 2026-12-08: the table designer keeps unsaved work and opens from the diagram

Owning rows: Open table designer drawer, Drawer header, Save / Apply /
Revert with change tracking, Empty-schema and disconnected states.

Changed:

- `src/features/runtime/designer/program.ts`: `draftChanged(original,
  draft)` compares the `TABLE` statements the two drafts state, so a new
  table is changed once it differs from an empty one and reordering fields is
  not a change.
- `table-editor.tsx`: a header with the table name, Copy name, an edit-state
  badge (Unsaved changes, Same as the engine, Empty) and a problem count;
  Revert (Clear for a new table); Save disabled while an existing table is
  unchanged.
- `designer-view.tsx`: closing the editor, opening another table or starting
  a new one with unsaved changes asks "Discard your changes to <name>?"
  first. A route `table` no table has opens a new table with that name.
- `models/table-detail.tsx` (new, moved out of `schema-diagram.tsx`, which
  went from 383 to 262 lines): "Open in designer" on a table, "Create table
  <name>" on a kind a relation names but no table declares.
- `schema-diagram.tsx`: the empty schema offers "Create a table"; its text
  named `MUTATE $schema`, which the designer does not use, and now names the
  `TABLE` statement. `schema-view.tsx` and the route pass `onDesign`, which
  sets `tab=design` and `table=<name>`.
- Tests: one added to `scripts/test-table-designer.mjs` (7 now).

No engine call is new: the designer's `TABLE` program was proven live in
increment 6. Not proven: the buttons and the discard dialog clicked in a
browser (type-checked and built only; no browser is installed here, and
installing Playwright's browsers waits on the owner's yes). Not guarded:
leaving the Schema view or closing the window with a changed draft.

Ledger: Open table designer, Drawer header and Empty-schema states to
native; Save / Apply / Revert stays partial on the engine's CANCEL. Not
native 214 to 211 of 348.

## Increment 17, 2026-12-08: hover focus on the schema diagram, and honest diagram settings

Settings > "Designer view" had seven preferences and the connection held seven
per-connection diagram fields. Nothing read any of them: before this change
`grep -rn "defaultDiagram\|diagram\(Algorithm\|Mode\|LineStyle\)" src` found
only `preferences.tsx`, `types.tsx`, `defaults.tsx` and `migrator.tsx`. Every
control in the group changed nothing on screen.

- `src/shared/ui/graph/focus.ts` (new): `hoverSet(graph, node, mode,
  directed)` lights nothing (`none`), the node and its direct links
  (`neighbours`), everything reached forward and, separately, backward
  (`chain`), or the connected component (`recursive`). `litNodes` and
  `edgeShown` moved here from `GraphCanvas.tsx` (633 to 608 lines).
- `GraphCanvas.tsx`: a `hoverFocus` prop, `neighbours` when left out, so the
  other graph views keep what they did.
- `schema-diagram.tsx`: reads three settings. Links curved or straight; links
  drawn: relations and event subjects, or relations only; and what hovering
  lights, also chosen in the diagram's toolbar ("Hover lights: ...").
- Settings group renamed "Schema diagram" with those three settings. Removed,
  with their types, option lists and defaults: algorithm, direction, strategy
  and table appearance, which the force layout cannot draw, and all seven
  per-connection fields. The migrator drops the stored values and maps old
  ones: line style `straight` stays straight and the rest become curved;
  `none`, `chain` and `recursive` hover values stay, anything else becomes
  direct links; record link `hidden`/`visible` becomes all links, since
  RRFlow has no field-typed record links (`schema-graph.ts` header).
- Suggested defaults: curved, all links, direct links (`defaults.tsx`).
- Tests: `scripts/test-graph-focus.mjs`, 9 tests (each mode on a directed
  graph, chain on an undirected graph, a cycle, an unknown node, hover over
  selection, which links stay drawn).

No engine call is new. Not proven: hovering in a browser (type-checked and
built only; no browser is installed here, and installing Playwright's browsers
waits on the owner's yes).

Ledger: Record-link visibility and hover focus, App-wide designer defaults to
native; Diagram layout options to partial (line style native; no layered
layout). Not native 211 to 209 of 348.

## Increment 18, 2026-12-08: a table list beside the schema diagram, and dead state removed

- `schema-diagram.tsx`: the Explorer's `TablesPane` beside the diagram:
  search, pinned tables first (the same pins as the Explorer), each kind's
  icon and model, Create a table. Its chevron hides it and "Show tables"
  brings it back; the choice is kept per connection in `designerTableList`,
  which nothing read before.
- `diagram-panels.tsx` (new): the list, canvas and definition as resizable
  panes. It mounts only once the schema is read, so `usePanelMinSize`
  measures the drawn panes; mounted with the diagram, it would measure
  nothing and keep the panes invisible.
- `components/TablesPane/entries.ts`: `tableEntry` moved from
  `features/explorer/services/table-entries.ts`, since a feature may not
  import another; a kind with no mode, such as one a relation names but no
  table declares, no longer shows a trailing dot.
- `GraphCanvas.tsx` held at 608 lines in `scripts/file-size-baseline.json`.
- Removed, nothing reading them (`grep -rn` over `src` found only their
  declarations): the connection's three GraphQL editor fields (the migrator
  drops stored values) and the interface store's table-creator,
  access-signup and docs-table state, plus three keys the store set that its
  type did not have.

No engine call is new. Not proven: the list, its hiding and resizing in a
browser (type-checked and built only; no browser here).

Ledger: Hide / reveal the table list to native. Not native 209 to 208 of 348.

## Increment 19, 2026-12-08: the Explorer creates and removes tables, and the palette lists them

- `src/shared/ui/change/DropTableModal.tsx` (new): the typed-name `DROP
  TABLE` dialog, moved out of `designer-view.tsx` (268 to 226 lines) so the
  Explorer uses the same one. It now also says when the engine left the
  program open, aborted or expired instead of committing it; before, the
  dialog closed and nothing was said.
- `src/rrflow/client/schema-program.ts` (new): `Disposition`, `programText`
  and `dropStatement`, moved from `features/runtime/designer/program.ts`,
  since a feature may not import another.
- `ExplorerView.tsx`: "Remove table" in each table's menu (deselects the
  table and rereads the schema after a drop); "Create a table" in the table
  list and in the empty state, opening Schema > Design tables on a new
  table.
- `src/providers/Commands/project-tables.ts` (new): the palette lists
  "Explore table <name>" for each table of the open project, from the
  `rrd-database` read the project layout already holds, so it makes no
  engine call of its own. `scripts/test-palette-tables.mjs`, 4 tests,
  including a project whose id prefixes another's.

No engine call is new: the `DROP TABLE` program is the one increment 6 ran
live. Not proven: the menu, dialog and palette clicked in a browser (no
browser here).

Ledger: Table context menu, New table, Explorer empty state and Command
palette: explore table to native; Remove table stays partial on the engine's
refusal message. Not native 208 to 204 of 348.

## Increment 20, 2026-12-08: CSV import without headers, with a delimiter, and renamed columns

- `src/features/runtime/import/plan.ts`: `CsvOptions` (`headers`,
  `delimiter`; an empty delimiter is detected, `\t` is a tab). Headerless
  files name their columns `column_1`, `column_2` and so on, and parse errors
  name the file's own line. `ImportMapping.names` writes a column under
  another property name (`propertyName`); `mappingProblems` names two
  columns that would be written as one property.
- `src/features/runtime/import/columns-table.tsx` (new): the per-column
  table, moved out of `import-view.tsx`, with a "Write as" field.
- `import-view.tsx`: the "First line names the columns" switch and the
  delimiter field, shown for a .csv; changing either reads the same file
  again. The import button stays off while a name clash is listed.
- `scripts/test-import-plan.mjs`: 2 new tests (10 in all): headerless
  parsing with a `;` delimiter, a tab delimiter, a comma delimiter keeping
  `;` in a cell, detection when empty, renaming, a clash and a blank name.

No engine call is new: rows still go through `previewChange` and
`commitChange` as increment 7 ran live. Not proven: the switch and fields
clicked in a browser (no browser here).

Ledger: Import CSV into a table stays partial; its gap is now only a table
the schema does not declare yet. Not native stays 204 of 348.

## Increment 21, 2026-12-08: the database file saves the tables you choose

- `src/features/runtime/dump/table-picker.tsx` (new): a search over table
  names (the shared `fuzzyMatch`), one checkbox per table in three columns,
  "Select all tables" half-ticked while only some are, "N of M selected" and
  "No tables matched your search".
- `database-dump.ts`: `chooseDumpTables` keeps the chosen tables and lists
  the rest in the header as "not chosen for this save"; `unchosenEnds` names
  a chosen relation whose declared ends were left out.
- `run-dump.ts`: `exportDatabase` takes the chosen set; `dump-view.tsx` shows
  the picker, the ends warning, and "Save N tables" while some are unticked.
- `scripts/test-database-dump.mjs`: 1 new test (5 in all).

Live proof (engine copy `/tmp/rrflow-engine`, built from engine main at
a724c89): `rrd-proof/database-dump/proof-dump.py` with one added step in
`dump-run.mjs`. A save of `cites` alone held its `TABLE` statement and its
400 rows, with `note` listed as not chosen; the full export, restore and
compare in the same run still matched (1,500 notes and 400 cites, 0 rows
differ). Evidence: `rrd-proof/database-dump/chosen-tables/`. Not proven: the
picker clicked in a browser (no browser here).

Ledger: Export database: choose tables to native. Not native 204 to 203 of
348.

## Increment 22, 2026-12-08: the connection badge opens import and the database file

- `src/features/runtime/project/connection-menu.tsx` (new): the project
  bar's connection badge opens on hover or click with "Import rows from a
  file" and "Save or restore the database", disabled with "Sign in to the
  project first" until a session is open. `layout.tsx` wraps the badge in it
  (363 to 369 lines).

The palette and Explorer entries already existed (increments 7 and 12).
Schema sync has no counterpart: every view reads the schema from the engine.
No engine call is new. Not proven: the menu hovered in a browser (no
browser here).

Ledger: Connection-menu entry points to native. Not native 203 to 202 of
348.

## Increment 23, 2026-12-08: straight edges in the query graph, and a stale parameters row

- `GraphSidebar.tsx`, `GraphPreview.tsx`: a "Straight edges" checkbox
  beside "Stray records", kept per connection in
  `Connection.graphStraightEdges`, which the type already declared and
  nothing read. The canvas redraws with straight or curved edges.
- Ledger row "Parameters: use in queries": its gap asked for a parameters
  panel with `$` completion. Both already exist (`VariablesPane.tsx`,
  `rrflowqlParameterCompletion` wired in `QueryPane.tsx`); the row now says
  so. It stays partial: the engine has no stored parameter, so one is sent
  with each query.

No engine call is new. Not proven: the checkbox clicked in a browser (no
browser here).

Ledger: Result mode: Graph to native (pause has no counterpart: the layout
does not run on). Not native 202 to 201 of 348.

## Increment 24, 2026-12-08: the Explorer marks indexed columns

- `src/rrflow/client/query-indexes.ts` (new): reads each query index's
  definition query, in the engine's canonical form (`FROM family:kind AT
  VALID n KNOWN HEAD [WHERE …] PROJECT a, b`, from `rrflow/ql/src/syntax/ast.rs`
  `Query::canonical`), and returns the indexes covering each column of one
  table. A count index (`PROJECT *`) marks no column.
- `src/components/DataTable/index.tsx`: an `indexed` prop; a covered
  column's header shows an index icon whose hover names each index, its kind
  and state, and its WHERE.
- `useExplorerWorkspace.ts` `useQueryIndexes` reads the indexes from the
  `rrd-storage` query the Storage view already caches; `ExplorerPane.tsx`
  passes them to the grid.
- `scripts/test-query-indexes.mjs`, 2 tests, added to `check`.

Live proof (engine copy `/tmp/rrflow-engine`, engine main a724c89):
`rrd-proof/index-markers/proof.py` ensured four indexes through
`query-index-ensure`, listed them through `query-index-list`, and ran
Connectome's own `indexedColumns`: `note.title` marked by two indexes,
`note.status` by one with its WHERE, `cites.weight` by one, and nothing for
the count index. Findings on the way, engine side: the request budget's
ceilings are reported one per refusal (max_output_bytes, then max_rows,
then max_batch_rows), so finding a budget the engine accepts took four
tries; a single-quoted string literal is refused (`expected string`), and
only double quotes work. Not proven: the header icon seen in a browser.

Ledger: Index marker on column headers to native; the table-badge part of
"Data table: columns, ordering, sorting, index badge" and the stale
"no selective export" in "Migration: export database hand-off" corrected.
Not native 201 to 200 of 348.

## Increment 25, 2026-12-08: places in query results, digest copy, map credit

- `src/components/DataTable/columns.ts` `withLocation`: a query result whose
  columns hold a geo row's point (`longitude`, `latitude`) or box (the four
  `southwest_*`/`northeast_*` columns) gains a `location` column before
  them; `TablePreview.tsx` uses it, so the place opens in the Geography
  explorer from the Query view as it does from the Explorer. The columns the
  query projected stay. `scripts/test-explorer.mjs`: 4 new assertions.
- `RowCell.tsx`: the drawer's title names the row itself when the query did
  not project the subject columns (before, it read `: field`).
- `ValueCell.tsx`: a digest cell has a copy button for the whole digest.
- `GeographyMap/index.tsx`: the map shows its tile credit ("Map tiles ©
  OpenStreetMap contributors, loaded from openstreetmap.org"); before, the
  attribution control was turned off, so the third-party tile source was
  stated nowhere.
- Ledger rows "Geography explorer drawer" and "Geography map rendering" said
  there was no native geography view; `GeographyDrawer`, `GeographyLink` and
  a `GeographyMap` that draws a point or box exist. Corrected.

No engine call is new. Not proven: a geo query run live through the Query
view, and the cells clicked in a browser (no browser here).

Ledger: Result mode: Table and Geography map rendering to native; the
geography drawer stays partial (read-only, subject named as text). Not
native 200 to 198 of 348.

## Increment 26, 2026-12-08: the ledger may not cite removed code; dead preferences wired or removed

The next item was "header sort in the Query and Tables views" (ledger row
"Data table: columns, ordering, sorting, index badge"). Reading the tree
showed both files it named, `query-rows.tsx` and `table-rows.tsx`, were
removed on this branch (commits 3c16a06c and 1d0de55e) and both grids already
sort. 35 rows cited files this branch removed, mostly the old Query lab, so
their status described a screen nobody can open.

- `scripts/render-capability-parity.mjs` `missingPaths`: `--check` now fails
  when a row's native or gap text names a path under `src`, `scripts`,
  `tests`, `docs` or `tools`, or a bare `.ts`/`.tsx` file name, that
  `git ls-files` does not hold. Engine Rust paths outside `src-tauri` and the
  dated second-reader notes are not checked.
  `scripts/test-capability-parity.mjs`: 2 tests. Before the rewrite it
  reported 35 rows.
- The 35 rows were rewritten against the current code, each claim naming a
  file that exists: Query view tabs, variables, result modes, empty-result
  display, JSON results, saved queries, record links, format, lint, pinned
  tables, graph label options, starter tabs, Explorer selection and filter.
  The mini embed and Highlight Tool rows now say they were removed (commit
  f2eb8e18). "Syntax highlighting" went from native to partial: the
  editor's keyword set omits program and clause words the engine's parser
  reads (BEGIN, MUTATE, COMMIT, CANCEL, TABLE, DROP, SELECT, NEAREST, FUSE,
  RRF, GROUP; read from `rrflow/ql/src`).
- Preferences with no consumer: "Suggest table names" and "Suggest param
  names" now gate completion in both rrflowQL editors
  (`complete.ts` `sourceCompletions`, `parameterCompletions` take an
  `enabled` reader; renamed "Suggest families and kinds" and "Suggest
  parameter names"); "Record inspector" line numbers now reach the record
  editor. Removed: "Version check timeout", "Function editor" line numbers
  and `resultWordWrap`, which nothing read.
  `scripts/test-rrflowql-script.mjs`: 1 new test (6 assertions).
- Removed the orphan `MiniQueryView.module.scss`.

Found, not fixed: `src/shared/util/config/migrator.tsx` migrates old config
keys, which the pre-release no-migration rule forbids; it needs its own
increment.

Commands: all 52 checks pass; `vite build` passes. No engine call is new, so
no live run. Not proven: the preferences toggled in a browser.

Ledger: 16 rows to native (starter queries, query tabs, variables, result
modes, result format, empty results, saved queries, pinned tables, graph
labels, editor preferences, row selection, WHERE filter validation, format,
value equality, record links, combined/individual views), 1 native to
partial (syntax highlighting), 5 re-statused within not-native (enforce
schema, diagram options, query validation and Highlight Tool to partial; mini
embed layout to engine cannot do it). Not native 198 to 184 of 348.

## Increment 27, 2026-12-08: the ledger check reads file names, not only full paths

- `scripts/render-capability-parity.mjs --check` now also checks bare and
  partial `.ts`/`.tsx` names in a row's native and gap text: a name with a
  folder must end a tracked file's path, a bare name must be a tracked
  file's basename. `scripts/test-capability-parity.mjs` covers it.
- It flagged 5 rows citing files the inherited client's removal deleted.
  Rewritten from the current code: Sidebar entries (route files and the
  removed export options), unreachable Docs topics (removed with their
  view), Sidebar appearance (modes native via `sidebarMode`, per-view hiding
  gone, so partial), Schema value-kind
  catalogues (`VALUE_TYPES` in `src/rrflow/model.ts`, the designer's
  `FIELD_TYPES`/`TABLE_MODELS`, `table-detail.tsx`), and value formatting
  (`query-values.ts` `plainValue`, Explorer "Copy as JSON"/"Copy record ID",
  `export.ts`).
- Two rows found stale while reading: live queries from a query tab
  (`execute.ts` `client.openLive` kind query with parameters,
  `LivePreview.tsx`, `live.rs` reconnect, `RECONNECT_ATTEMPTS` 3,
  `MAX_LIVE_SUBSCRIPTIONS` 8) and file-backed query tabs (`strategy.ts`,
  `desktop.tsx` "Open a project before opening query files",
  `query-commands.tsx` "Open query file...", `TabEntry.tsx` reveal).

Commands: all 52 checks pass; `vite build` passes; `--check` exits 0. No
engine call is new, so no live run.

Ledger: 3 rows to native (live queries, file tabs, value formatting), 1 to
partial (sidebar appearance), 3 rewritten without a status change. Not
native 184 to 181 of 348.

## Increment 28, 2026-12-08: rrflowQL words read in the place the engine reads them

- `classify` (`src/editor/rrflowql/engine/classify.ts`) takes a script's
  separators, so each statement starts where `readScript` ends the last one.
  A transaction program's BEGIN, TABLE, DROP TABLE, MUTATE, COMMIT and CANCEL
  are keywords at a statement's start only; a TABLE statement reads kind,
  model, `(field type REQUIRED UNIQUE, …)`, `FROM a | b TO c`, UNIQUE PAIR,
  MAX OUT/IN and OPEN in the order `schema.rs` reads them.
- Queries: SELECT, totals (COUNT/SUM/MIN/MAX/AVG followed by `(`) with AS,
  GROUP BY, NEAREST TO … METRIC … FUSE field MATCH … RRF, MATCH ALL/ANY,
  traversal TO targets, pattern START EACH, STEP and EDGE WHERE, and the
  vector and pattern families. A word in a field's place stays a field
  (`PROJECT group, max, to`).
- Read from `rrflow/ql/src/syntax` at RRFlow main (a724c89): `parser.rs`,
  `nearest.rs`, `projection.rs`, `schema.rs`, `parse.rs`. The engine
  Connectome pins (97bc9f9) has none of NEAREST, GROUP BY, totals, patterns
  or TABLE statements (`git grep` of its `rrflow/ql/src`), so these run only
  once the pin moves.
- The word sets moved to `keywords.ts` to keep `classify.ts` under the
  400-line gate. `layout` also breaks a SELECT's FROM, NEAREST and GROUP.
- `scripts/check-rrflowql.mjs`: 3 new checks (173 in all).

Commands: all 52 checks pass; `vite build` passes. Not proven: the
highlighting seen in a browser.

Ledger: "Syntax highlighting" partial to native. Not native 181 to 180 of 348.

## Increment 29: the whole schema registry, and the desktop live tests

Relay 2026-12-08 02:39Z: the owner's "Yes, install both" (the TypeScript
SDK's locked packages and Connectome's test dependencies).

- `rrd_schema` (`src-tauri/src/rrd.rs`) now returns `schema_view`: every
  table (the 256-table cap and the `truncated` flag are gone), each with its
  domain (its own, `default`, or the engine domain for engine-owned kinds) and
  its tags, plus the registry's migration, domains and tag categories, which
  the command used to drop.
- The types moved to `src/rrflow/client/schema-views.ts` (re-exported from
  `session.ts`, which the size gate only lets shrink). The preview banners in
  the Schema view, diagram and designer are removed. The table detail shows
  the domain and tags; `tableDefinition` adds the table's `organisation`
  entry in the registry's own keys (`scripts/test-schema-graph.mjs`).
- `the_lenses_read_a_live_engram` (`src-tauri/src/rrd/client/process.rs`)
  asserts against a live engine that the view's table count, domain, tags,
  migration and revision match the registry.
- Row 52 (where clause) to native: the filter is the engine's whole WHERE
  grammar per the pinned golden; the gap is MATCH under OR or NOT.

Test dependencies: Playwright browsers could not be installed: the
environment points `PLAYWRIGHT_DOWNLOAD_HOST` at an unreachable address and
sets `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD`, and `/opt/pw-browsers` is empty. Not
worked around. The browser smoke tests did not run.

Desktop live tests (`cargo test … rrd::client::process:: -- --ignored`,
skipping the bundled-sidecar and seed tests) against the engine at the pinned
revision 97bc9f9:
- A plain `cargo build`: 31 of 32 passed; the provenance check failed (the
  binary carried no revision).
- Built with `scripts/build_rrflow.py --profile dev` from a git clone at
  97bc9f9: 32 of 32 passed in 315 s.
- The engine at RRFlow main (a724c89) is refused by this client as a
  different public contract, as designed: the pin has to move to use main.

Commands: 52 checks pass, `vite build` passes, `cargo fmt --check` and
`cargo clippy --all-targets -D warnings` pass.

Ledger: rows 52 and 80 to native, row 106 rewritten (indexes and statement
text still missing). Not native 180 to 178 of 348.

## Increment 30: the engine pin moves to RRFlow main 4cb94da

Found while running the Rust unit tests, which link here now that the test
dependencies are installed: `a_schema_program_binds_no_mutation`
(`src-tauri/src/rrd/client/program.rs`, written in Increment 6 but never run)
failed. At the old pin 97bc9f9 the contract refuses a transaction program with
no mutation binding (`rrd/contract/src/query.rs`: "binding count must be in
1..=256"), and its rrflowQL has no `TABLE` or `DROP TABLE`. So the table
designer (Increment 6) and the Query editor's schema programs (Increment 10),
proven then by wire calls against engine main a724c89, could not have worked
in a Connectome built from this pin. Main allows zero bindings.

- Pin moved to 4cb94da (RRFlow main, #566 merged 2026-12-08 02:05Z) in
  `package.json`, `pnpm-lock.yaml`, `src-tauri/Cargo.toml` and `Cargo.lock`.
  The contract diff from 97bc9f9 is 8 files, 66 lines.
- Engine built with `scripts/build_rrflow.py --profile dev` from a clone at
  4cb94da; receipt verified with `build-sidecar.mjs --verify-receipt`; staged
  as the sidecar and checked.
- The three goldens rewritten by that engine (`CONNECTOME_WRITE_GOLDEN=1`):
  only the revision changes, and one refusal reason ("totals without GROUP BY
  return one row").
- New live test `process/designer.rs`: through `NativeRrdClient::query_program`
  a `CANCEL` program changes nothing; a schema-only `TABLE` program commits and
  the schema view shows the table with its required field and a new revision;
  a required field the fixture's rows lack is refused with the revision
  unchanged; `DROP TABLE` removes the empty table.
- The Schema view's table detail shows the table as an rrflowQL `TABLE`
  statement, highlighted, using the designer's own `tableStatement`, or names
  why no statement can state it.

Commands, at 4cb94da: `cargo test` 91 passed; `cargo test … process:: --
--ignored` 34 of 34 passed (328 s), including the bundled sidecar; the new
designer test passed; `cargo clippy --all-targets -D warnings` and `cargo fmt
--check` pass; 52 checks pass; `vite build` passes.

Ledger: row 106 (table definition) to native; rows 335 and 340 no longer say
the pin predates the language. Not native 178 to 177 of 348.

## Increment 31: Connectome main merged in, its engine paging kept as the one path

Connectome main moved from f5c45e58 to 40af1927 while this branch was open:
#133 pages, orders and counts the Explorer's rows in the engine, #134 removes
nine Documentation topics nothing rendered, #135 pins engine main 72630086
(RRFlow #573) and rewrites the goldens. Merged with `git merge origin/main`
(no rebase, no history rewrite); 18 files conflicted.

What was kept, and why:

- Explorer rows: main's version is the one implementation. It reads the count
  and the page at one `known_at_cursor`, orders by type with `NULLS LAST`, and
  sorts nothing on the client. This branch's client-side window and sort
  (`windowStart`, `engineOrders`, `useTableCount`) are removed, not kept beside
  it.
- `services/row-query.ts` moved to `src/rrflow/client/row-query.ts`, where this
  branch keeps engine-read code; `read-table.ts` now counts once
  (`countTable` returns the total and its read point) and reads every page
  through `tablePageQuery` at that point, so export, dump and Clear table read
  one consistent table. Clear table keeps this branch's
  `MAX_CHANGE_MUTATIONS` refusal; main's `CLEAR_LIMIT` is dropped.
- Pin files, lockfiles and goldens: main's side, at 72630086.
- Ledger: main's "removed on 2026-12-08" wording for the Documentation row;
  three rows that named the old pin now name 72630086. Counts unchanged:
  not native 177 of 348.

Commands, at 72630086: engine built from a clone with
`scripts/build_rrflow.py --profile dev`, receipt verified, staged as the
sidecar and checked; `cargo test … process:: -- --ignored` 35 of 35 passed
(451 s), the three goldens matching with no rewrite; `cargo test` 91 passed;
`cargo clippy --all-targets -D warnings` and `cargo fmt --check` pass; 52
checks pass (17 Explorer tests among them); `vite build` passes.

Not run: Playwright browser smoke tests (no browsers can be downloaded here).
Not pushed: GitHub write access to connectome-development is still not granted
to this session.

## Increment 32: reconnect, schema refresh from the change stream, engine drift

Starting revision: 87833126 (this branch after Increment 31), engine pin
72630086.

What changed:

- One schema cache key. `schemaQueryKey(sessionKey)` in
  `src/rrflow/client/schema-views.ts` replaces the literal key in 13 files, so
  one invalidation reaches every view that reads the schema.
- Automatic reconnect. `src/features/runtime/project/use-reconnect.ts` asks an
  unreachable engine again after a wait from `src/rrflow/connection/reconnect.ts`
  (1 s doubling to 30 s, 20 % spread, no limit on tries); the project badge
  reads Reconnecting while a try runs and the alert names the next try. A
  refusal is not retried.
- Live changes reopen. `use-live-changes.ts` reopens the stream after a
  retryable end, from the last cursor it delivered, with the same waits; the
  engine tab shows "Reconnecting to live changes (try N)". A live batch with a
  change whose target is `schema` reads the schema again.
- Session after an engine restart. `session.tsx` opens a session once per
  endpoint, and also when the stored session's instance is the instance the
  handshake reports, which an engine restart at a new address produces.
- Palette: "Reconnect to the engine" (intent `reconnect-engine`) and "Read the
  schema again" (intent `refresh-schema`).
- Engine drift. `src/rrflow/connection/engine-drift.ts` lists the differences
  between the connected engine's version and capabilities and the pinned offer
  (`src/rrflow/fixtures/engine-offer.json`); `engine-drift.tsx` shows them in the
  project layout.

Live proof at 72630086 (desktop process tests, `-- --ignored`):

- `process/designer.rs`: a committed TABLE program reaches the change stream
  as exactly one change, target `schema`, operation `put_schema`, carrying the
  new schema revision.
- `process/offer.rs`: the engine reports the `rrd-contract` version Connectome
  is built against (read from `Cargo.lock`).
- `process/live.rs`
  `a_restarted_engine_keeps_its_instance_and_the_stream_resumes_on_a_new_session`:
  the stream ends with a message and `retryable`; the instance id is kept; the
  old client fails if the address moved; a new session reads after the
  delivered cursor and gets the later commit and not the earlier one.

A first version of the restart test reopened on the old connection and failed
with a transport error: the engine serves the same instance at a new address.
The test now proves the path the window takes (new session, resume after the
cursor), and `session.tsx` gained the same-instance rule.

Ledger: rows 215, 216, 220, 232 and 339 native; 328 and 337 partial with the
engine limits named (no geometry value type; record references and sources
cannot be parameters). Not native: 172 of 348 (was 177): 51 partial, 31 with an
engine operation and no screen, 5 missing, 85 needing engine work.

New engine gap: the handshake reports the product version (frozen at 1.0.0)
but no source revision, so two builds compare equal. Recorded in
rrd-endpoints-needed.md.

Commands: 55 checks pass (`test-reconnect.mjs` 4, `test-engine-drift.mjs` 3
new); `vite build` passes; `cargo fmt --check`, `cargo clippy --all-targets -D
warnings` pass; `cargo test` 91 passed; live process suite `process:: -- --ignored` 36 of 36
passed at 72630086 (508 s).

Not run: Playwright browser smoke tests (no browsers here). Not pushed: the
session cannot push to connectome-development.

## Increment 33: the window's own call log

Starting revision: d926ca92. Owner direction 2026-12-07 asked for UI
measurements; this is the client half: how long each request to the engine
takes, seen from the window.

What changed:

- `src/rrflow/connection/call-log.ts`: a bounded, newest-first record of
  native calls (command, start, duration, answered or failed, failure message,
  retryable). Arguments and answers are never kept, because they can carry a
  credential or record data.
- `src/rrflow/session.ts`: the one `call()` path every native command takes
  records into it; the error conversion moved to `commandError()` unchanged.
- `src/features/runtime/activity/calls-view.tsx` and route
  `/runtime/$id/activity/calls` ("Calls from this window"): Record calls
  switch, per-request summary (calls, failed, median, slowest), newest-first
  list, filter by request, failure message on click, Clear, Save as JSON.
- The two inherited settings that had lost their consumer now drive it
  (Preferences > Connection: "Record calls", "Calls kept", bounded 10 to
  10,000), applied by `useCallLogSettings` in the project layout.
- Palette: "View the calls this window made" (aliases Connection diagnostics,
  Diagnostics, Call log, Request timings).

Proof: `scripts/test-call-log.mjs` (5 pass) and
`scripts/test-call-recording.mjs` (2 pass), the second driving the real
`RrdSessionClient` call path through a stand-in Tauri bridge: an answered and
a refused command are recorded with outcome and retryable, the profile
argument appears nowhere in the log, and nothing is recorded while off. 57
checks pass; `vite build` passes (route tree regenerated).

Not proven: the view in a running window against a live engine. The desktop
window cannot be driven here (no browser for Playwright), and the Rust side is
unchanged, so the live process suite does not reach it.

Ledger: 304 and 346 native; 235 partial (no per-call result bodies, by choice;
no progress timeline). Not native: 170 of 348 (52 partial, 28 with an engine
operation and no screen, 5 missing, 85 needing engine work).

## Increment 34: the record editor checks its contents as the engine would

Starting revision: 8f5e5041.

What changed:

- `contentsProblem` in `src/rrflow/client/mutations.ts`: each value against
  its declared type (the existing `typedProperties`), then, on a strict table,
  a missing required property and an undeclared property when the table takes
  none. The words are the engine's
  (`rrflow/db/src/access/semantic_commit/schema_check.rs` at 72630086).
  `TableDeclaration` gains the `mode` and `additional_properties` the schema
  view already carries.
- `RecordEditor.tsx` runs it 250 ms after the last keystroke, shows the
  problem under the editor, and keeps Preview off until it is fixed or while a
  check is pending.

Proof:

- `scripts/test-record-contents.mjs`: 5 pass.
- Live at 72630086, `process/record_rules.rs`
  `the_engine_refuses_record_contents_in_the_words_the_editor_repeats`: a
  table made by a `TABLE` program reads `mode: strict` and
  `additional_properties: false` in the schema view; the engine refuses a
  missing `title`, an undeclared `colour` and a string `rank` with the same
  words; contents that keep the rules commit. Passed (10 s).
- 57 checks, `vite build`, `cargo fmt --check`, `cargo clippy -D warnings`
  pass.

Found, not fixed: an engine refusal reaches the window as the transport's
debug text, for example
`RRD API 400 Bad Request: InvalidArgument: Query("... \"title\"")`, with its
quotation marks escaped. The editor now catches these three cases first; the
display of other refusals is unchanged.

Ledger: 329 native. Not native: 169 of 348 (52 partial, 27 with an engine
operation and no screen, 5 missing, 85 needing engine work).

## Increment 35: saved rows, templates over the RRD profile

Starting revision: b5ef78e4.

- Ledger row 187 (save a set of record identities) was stale: the Query
  results pane already saves rows as CSV (identity first) and as engine
  Parquet (`saveCsv`, `saveParquet` in `src/features/query/services/export.ts`),
  and the Parquet path is proven live by `process/effects.rs`. Now native.
- Templates: `src/shared/util/config/templates.ts` (`templateOf`,
  `applyTemplate`, `servedTemplate`). A template now keeps labels (the editor
  used to drop them), expected instance, SSH host, project folder and
  credential file path; the editor uses the one address editor with its live
  probe (`RuntimeEndpointDetails`); the "Served engram" template carries the
  served instance, project and credential file and no inherited sign-in
  fields. `src/components/ConnectionDetails/address.tsx`, a second address
  editor used only by templates, is removed.
- Row 275 to partial: the inherited auth levels are gone from the code; more
  than one principal per project waits on the engine's account routes.

Proof: `scripts/test-templates.mjs` (3 pass); 58 checks and `vite build`
pass. Not exercised in a running window (no browser here).

Not native: 167 of 348 (53 partial, 24 with an engine operation and no
screen, 5 missing, 85 needing engine work).

### CI fixes on PR #136

- Browser smoke (33 of 44 failing on the PR head): the tests still looked
  for the "RRD HTTP host" label that the shared runtime endpoint editor
  renamed "RRD host", and one asserted exactly one handshake although the
  editor now probes the typed address before Save. Tests updated; the smoke
  job then passed on GitHub (403c19bc).
- Merge queue: `live_changes_arrive_in_order_across_renewal_and_replacement`
  lost its stream once in the queue run (36 of 37). Cause, read in the
  engine (`rrd/engine/src/engine/session/state.rs`): replacing a session
  closes the old one on the engine before the client publishes the new
  lease, and the engine's next poll of the old connection refuses the
  subscription with `SessionExpired` (FailedPrecondition, subscription
  target). The client ended the subscription on that refusal. The same order
  is in the product path, where `lease()` replaces a session renewal cannot
  save. `src-tauri/src/rrd/client/live.rs` now treats a refusal or a lost
  socket that coincides with a refresh as the refresh and continues on the
  new lease; a real refusal comes back there and ends it. The live test
  helper prints an `Ended` event when one arrives, so a repeat names its
  reason.
- Not reproduced locally: the live suite passed 3 times single-module and
  twice whole-suite in parallel, once with six CPU-bound loops running
  (37 of 37, 181 s). The fix rests on the engine code read, not on a
  reproduction.
