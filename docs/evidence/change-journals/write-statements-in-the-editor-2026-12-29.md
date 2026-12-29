# Statements that write a record and a relation, in the Query editor

**Status:** built; run against the engine at the pin by test; the desktop application was not opened
**Date:** 2026-12-29

## Why

Required: in the existing Query, Editor view a person types a program that defines a table, writes
two records and a relation, then a query that reads them, and sees what the engine answered and what
it refused. Nothing made up stands in for the engine.

The engine gained `PUT record`, `PUT relation` and `RETIRE record|relation` as statements of a
transaction program (engine pull request 712, revision `c6c5a799`). Its operation and its request and
answer types did not change.

## What the editor did before, and does now

| | Before | Now |
|---|---|---|
| Sending | A `BEGIN; ...; COMMIT;` run was already one request to `rrd_query_program`, whatever its statements (`src/rrflow/ql/script.ts`, `joinPrograms`); the native side sends the text as written (`src-tauri/src/rrd/client/program.rs`) | The same. No change was needed |
| The answer | Already shown: state and mutation count in the header, the commit receipt as the engine returned it and the canonical program (`results/preview.ts` `runJson`, `RunSummary.tsx`); a refusal in the engine's words, placed in the script when the engine names a place | The same. No view, route or status text was added |
| Reading the text | `PUT`, `RETIRE` and `UNTIL` were plain words; `record prompt:p1` and a relation's ends were not addresses; a field list was not read | Each word is drawn in the place the engine reads it; every `kind:id` is one address, so it links to its record |
| Completion | After a write statement's `FROM`, the source families of a query were offered | Nothing is offered inside a write statement |
| Bindings | `MUTATE $x` inside a string a statement writes was taken for a binding, and the program was refused here for a missing Variable, before the engine saw it | A string names no binding |
| Engine pin | `377c8b76`: an engine that refuses `PUT` | `c6c5a799` |

## What changed

| Where | What |
|---|---|
| engine pin | `377c8b76` to `c6c5a799`: `package.json`, `src-tauri/Cargo.toml`, both lock files; the three fixtures in `src/rrflow/fixtures/` rewritten by their process tests from the engine at the pin, then formatted (one line each; the engine's offer, values and query corpus are otherwise unchanged) |
| `src/rrflow/ql/keywords.ts` | `PUT` and `RETIRE` open a statement; `WRITE_KEYWORDS` (`PUT`, `RETIRE`, `FROM`, `TO`, `AT`, `VALID`, `UNTIL`) and `WRITE_FAMILIES` (`record`, `relation`). `UNTIL` is not a query keyword, so a field of that name stays a field |
| `src/rrflow/ql/write-statement.ts` (new) | the words of one write statement in the order `rrflow/ql/src/syntax/mutation/parse.rs` reads them: what it writes, the address, each end, the times, each field's name, its value (`true`, `false`, `null`, a decimal, `MAP`) |
| `src/rrflow/ql/classify.ts` | a statement that starts `PUT` or `RETIRE` is read by the file above; its parentheses are its own, not a query's |
| `src/editor/rrflowql/codemirror/complete.ts` | no source completion inside a write statement |
| `src/features/query/editor/services/program.ts` | binding names are read outside strings |
| `src-tauri/src/rrd/client/program.rs` | the module comment names the write statements; one test: a program of write statements is sent as written and binds nothing |
| `src-tauri/src/rrd/client/process/statements.rs` (new), `process.rs` | one case against a real engine (below) |
| `scripts/check-rrflowql.mjs`, `scripts/test-rrflowql-script.mjs`, `scripts/test-query-view.mjs` | cases for each of the above |

`scripts/view-registry-at-the-pin.json` records no revision and is unchanged.

## What the real engine returned

`a_program_defines_writes_and_relates_and_a_query_reads_it_back` installs and serves a fresh engram
with the engine built at `c6c5a799` and drives the console's own native commands:

1. Before any table: `BEGIN; PUT record prompt:p1 ...; COMMIT;` is refused with
   `table prompt is not defined`.
2. One program with `TABLE prompt document (title string REQUIRED, score decimal)`,
   `TABLE caused graph_relation FROM prompt TO prompt (weight decimal)`, two `PUT record` and one
   `PUT relation`: state `committed`, `mutation_count` 4 (the two tables are one schema revision),
   a receipt with `mutation_count` 4, change-log cursors 3 to 6, `idempotent_replay` false, and the
   canonical program with each field list in name order.
3. `FROM record:prompt AT VALID 1200 KNOWN HEAD PROJECT id, title, score ORDER BY id` returns
   `p1, one, 1` (typed decimal) and `p2, two, null`.
4. `FROM relation:caused AT VALID 1200 KNOWN HEAD PROJECT id, from_id, to_id, weight` returns one
   row: `c1, p1, p2, 0.5`.
5. A field the closed table does not declare is refused with
   `table prompt declares no field "colour" and is not OPEN`, and the table still holds two records.
6. `RETIRE relation caused:c1 AT VALID 1300` commits one mutation; the relation read at 1400 returns
   no row.

## Surfaced while building

- The engine binary in the engine checkout was built at 09:59, before revision `c6c5a799`. It was
  rebuilt there with `python scripts/build_rrflow.py --profile dev --allow-dirty` at two build jobs
  (2 minutes 36 seconds; only ignored build output was written) and copied out, because the engine
  refuses a hard-linked executable.
- `classify.ts` reached 401 lines against the limit of 400; the write-statement reader became its
  own file.
- The first run of the two smoke files failed one case, "a query can be saved, and every run is in
  the history"; its output was not kept. The case then passed alone and the two files passed whole
  four times in a row. The cause is not established.

## Checks

| Command | Result |
|---|---|
| `pnpm check` | exit 0; `rrflowQL holds: 71 engine queries and 3 RRFlow vectors at c6c5a799, 227 checks`; three warnings that were there before |
| `pnpm build` | exit 0 |
| `cargo test --manifest-path src-tauri/Cargo.toml --all-targets --locked` (two build jobs) | 118 passed, 0 failed, 55 ignored |
| `cargo clippy --all-targets --locked -- -D warnings` in `src-tauri` | clean |
| the three fixture tests with `CONNECTOME_WRITE_GOLDEN=1`, then `pnpm qa` | 3 passed; one line changed in each fixture |
| against the engine at the pin, `--ignored --test-threads=1`: `process::language` | 2 passed |
| the same: `process::offer`, `process::values` | 1 passed each, without the write flag |
| the same: `process::statements` (new) | 1 passed |
| the same: `process::designer`, `process::parameters` | 1 passed each |
| `pnpm exec playwright test tests/smoke/query-view.spec.ts tests/smoke/code-editor.spec.ts` after `pnpm build` | first run 7 passed, 1 failed (above); four later runs 8 passed |

## Not done

- The desktop application was not opened, in preview or otherwise. No test types a write program in
  the editor's own window against a real engine: the editor's reading and splitting of the text are
  tested in Node, and the native command is tested against the engine.
- No browser smoke case types a write program: the browser has no engine, and its stand-in would
  answer with made-up figures.
- The every-view capture was not run. No screen's layout changed; only the colours of words in a
  script that holds a write statement.
- The other process tests (49 of 55 ignored) and the other smoke files were not run.
- The receipt's interface in `src/rrflow/session.ts` lists five of the receipt's fields; the engine
  returns more, and the result shows all of them because it prints the object as returned.
- Formatting (`src/rrflow/ql/format.ts`) does not lay out a program's statements; it did not before.
- Not read: `docs/reference/client/connectome.md` beyond its headings and its lines about the pin;
  the session plan and the measurement plan; the framework outside section 1.5; the editor's
  components other than `ResultPane`, `RunSummary`, `CombinedPreview`, `IndividualPreview` and
  `preview.ts` (so not `QueryView`, `QueryPane`, `TablePreview`, `GraphPreview`, `LivePreview` or
  the plan components), and its hooks other than `useScriptLanguage`; `src/rrflow/ql/format.ts` and `refusal.ts`; `src/rrflow/session.ts` outside lines 165
  to 200; `process.rs` outside lines 1 to 140 and 455 to 480; the engine's `words.rs` beyond its
  keyword reader.
