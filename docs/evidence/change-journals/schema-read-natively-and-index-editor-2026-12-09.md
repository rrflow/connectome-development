# Connectome reads the schema from the engine's own description; the designer adds query indexes

**Status:** active landing evidence
**Owner:** the native RRFlow client work, after pull request 157

## Change brief

**Baseline:** `main` at `afbe5782` (pull request 157 merged).

**Why:** the owner, 2026-12-07, asked for the inherited code to be authored as RRFlow and taken out of Connectome. Connectome linked the engine's own rrflowQL grammar and core crates (`rrflow-ql`, `rrflow-core`, and through them `rrflow-kv`, `rrflow-lsm`, `rrflow-mx` and `rrflow-tx`) only to parse the schema text the engine sends. A client that carries the engine's parser is a second reader of the catalogue. The dependency authority allows only `rrd-client` and `rrd-contract`.

**Current behaviour:**
- `rrd_schema`, the database view, the Documentation view and the change view parsed the schema text in the native layer with the engine's grammar.
- The designer could not add a query index; the definition query was shown as plain text.

**Target:**
- The engine describes its schema as rows (engine pull request 587: `FROM schema:table`, `schema:domain` and `schema:category` at a known cursor), and Connectome reads it through the public query operation. No engine crate but the two contract crates is linked.
- The schema diagram adds a lookup, full-text or count index to a table through the engine's ensure operation, with the definition in an rrflowQL editor.

**Failure oracle:**
- the schema view lists a different table count than the catalogue text declares, or a wrong model, domain or migration;
- the designer, record rules, documentation or lenses live tests fail;
- `cargo tree` still lists an engine crate other than `rrd-client` and `rrd-contract`;
- clippy, a type check, a unit test or the dependency authority check fails.

**Decision:** a table's `properties.table` in the view is the engine's `properties` column, every field the table declares whichever model's definition holds it. The view keeps its shape, so no front-end reader changed.

**Stop conditions:** none reached.

**Research decision:** none. No upstream source was read.

**Trace and debugging decision:** none.

## Verified for the record

*Changed:*
- `src-tauri/Cargo.toml`, `Cargo.lock`: `rrflow-ql` and `rrflow-core` removed; `rrd-client` and `rrd-contract` pinned to engine `760d5e16` (pull request 587). Six engine crates leave the lock.
- `package.json`, `pnpm-lock.yaml`: `@rrflow/rrd-client` pinned to the same revision.
- `src-tauri/src/rrd/client/schema.rs` (new): `schema_view`, three schema-description queries at the read's known cursor, and `schema_tables` for the database view.
- `src-tauri/src/rrd.rs`: `rrd_schema` calls it; `catalogue` and the parsing `schema_view` are gone.
- `src-tauri/src/rrd/view.rs` `database`, `view/effect.rs` (a schema change shows its statements, not a parsed table count), `client/documentation.rs` `documented_table`: read the described schema.
- Live test fixtures write their tables as rrflowQL text (`process.rs` `FIXTURE_TABLES`, `values.rs`, `language.rs`) instead of printing an edited registry with the engine's printer.
- `src-tauri/src/rrd/client/index.rs`, `process/index.rs` (new), `main.rs`: the `rrd_query_index_ensure` command and its live test.
- `src/components/QueryIndexList/AddQueryIndex.tsx` (new), `index.tsx`, `src/rrflow/client/query-indexes.ts`, `schema-diagram.tsx`, `table-detail.tsx`, `session.ts`: the index editor.
- `src-tauri/src/rrd/error.rs`: the parse refusal is read in the engine's plain wording at the new pin.
- Goldens `engine-offer.json`, `engine-queries.json`, `engine-values.json` rewritten from the engine at the new pin.

*Live RRD proof:* `cargo test --locked rrd:: -- --include-ignored` with `RRFLOW_BIN` set to a debug build of engine `760d5e16`. Passed on the engine: `the_lenses_read_a_live_engram` (the schema view's table count equals the `TABLE` statements in the catalogue text; `document` is in `default` with no tags; migration, revision and known cursor match the read; the database view draws the fixture's records and relations), `the_designer_creates_checks_and_drops_a_table_on_a_live_engine`, `the_engine_refuses_record_contents_in_the_words_the_editor_repeats`, `the_documented_requests_work_as_written_against_a_live_engram`, `the_designer_defines_query_indexes_on_a_live_engine`, and the rest of the process suite apart from the checks below.

*Ledger:* "Code inputs with query-language highlighting in the designer" and "Docs: Schema > Analyzers and Concepts > Full-text search articles" are reworded (the index editor is native; the rest stays partial). "Sandbox: strict mode preference" and "Extract record tables from a field type" were stale and move from engine support with no native UI to partial. Of 348:

| Status | Rows | Before |
| --- | --- | --- |
| Native | 173 | 173 |
| Partial | 56 | 54 |
| Engine support, no native UI | 6 | 8 |

152 are not yet native.

## Checks not run or not passing locally

- `the_bundled_engine_serves_as_the_verified_sidecar` needs the staged sidecar (`scripts/engine/build-sidecar.mjs`); CI stages it.
- `selected_source_worker_roundtrips_through_installed_ui_adapter` compares the installed binary's source revision with the pin; a local debug build carries no build stamp, CI's does.
- The render smoke tests (Playwright) were not run locally; CI runs them.
- No window capture of the index editor.
