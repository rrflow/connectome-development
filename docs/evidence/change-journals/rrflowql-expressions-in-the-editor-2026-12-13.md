# The query editor reads computed values, HAVING, LEFT JOIN, subqueries and comments

**Status:** active landing evidence
**Owner:** the native RRFlow client work; the Connectome half of the engine's rrflowQL packages Q2 and Q3 (engine branch `ql/expressions-clauses-20261212`)

## Change brief

**Baseline:** `main` at `9218a143`.

**Why:** the owner, 2026-12-12: an engine capability lands with what uses it, and the subject is built whole before it waits on a gate. The engine's query language gained computed columns, functions, comparisons of computed values, `HAVING`, `LEFT JOIN`, subqueries, stored-function calls and comments.

**Current behaviour:** the Query view sends whatever is typed, so the new clauses already run. The editor does not know them: it draws `HAVING`, a function name and an operator as plain words, reads a subquery's `FROM` as a field, has no comments outside a script's `--` notes, and offers no function while typing.

**The plan, made before any change:**

| Place | Before | In this package |
|---|---|---|
| The tokenizer mirror (`src/editor/rrflowql/engine/scan.ts`) | no comments; five lexical refusals | skips `--` and block comments where a word would begin and reports them; "unterminated comment" |
| The words (`engine/keywords.ts`) | no `HAVING`, `LEFT`; no functions | both, the twelve functions, the clauses that hold values |
| Reading each word in place (`engine/classify.ts`) | `WHERE` conditions only | functions and `fn:name`, arithmetic operators, `AS` after any value, fields on either side of a comparison, `HAVING` conditions, a subquery's own clauses with the outer clause resumed after it |
| Layout (`engine/format.ts`) | one line for each clause | `HAVING` and `LEFT JOIN` too; a subquery stays on its line; a query with a comment is kept as written |
| Highlighting (`codemirror/language.ts`) | thirteen roles | a function role; the engine's comments drawn as a script's notes are |
| Completion (`codemirror/complete.ts`) | fields after seven words | also after `HAVING`, `SELECT`, a comparison and an operator; the twelve functions where a value goes |
| A script's notes (`engine/script.ts`) | blanked before sending | unchanged, and now said why: a note may hold a `;` or a quote |
| The live corpus (`src-tauri/src/rrd/client/process/language.rs`) | 52 queries | 19 more, each run on a real engine |
| The Query view, results, the highlight tool, the designer's code inputs | use the pieces above | nothing of their own to change |

**Target:** as the third column, with the engine pinned at `3b79a030`.

**Stop condition:** the editor's reading of a query the engine accepts differs from its reading of the engine's canonical text for it. Checked by `scripts/check-rrflowql.mjs` for every accepted query in the corpus.

## Verified for the record

*Live proof:* `RRFLOW_BIN=<engine 3b79a030> cargo test -- --ignored` passed 43 of 45, the two others being the tests that need CI's stamped binary and staged sidecar. `the_rrflowql_golden_matches_the_engine` runs the 71 queries of the corpus through the console's own query command on a freshly installed, served engram and writes what the engine answered.

*What the live corpus found in the engine:* `WHERE starts_with(title, "Doc")`, a yes-or-no function alone, was refused with "expected comparison operator". The engine now takes a value alone as a condition, and writes it back alone in its canonical text so that it keeps its three-valued meaning. Both were fixed on the engine branch before this was pinned.

*Two corpus entries changed meaning:* `invalid_field` (`ti-tle = "a"`) and `bare_word_value` (`title = open`) were parse refusals. They are now read as `ti - tle` and as a field compared with a field, and refused at binding because no such field exists; the fixture records the engine's new answer.

*The language check:* `node --experimental-strip-types scripts/check-rrflowql.mjs`: 71 engine queries and 3 RRFlow vectors at `3b79a030`, 226 checks. Two blocks are new: computed values, calls, `HAVING`, `LEFT JOIN` and subqueries are read in place, with the laid-out text of a grouped query compared line by line; and comments are skipped as the engine skips them.

*Ledger:* "Query language expressiveness" moves from "engine cannot do it" to partial; "Functions: call from queries" from "engine cannot do it" to partial; "Custom function autocompletion" from missing to partial.

## Regression evidence

The whole suites were run before the push. The first run of `pnpm check` failed in `scripts/test-rrflowql-script.mjs`, in two tests this change makes untrue: one asserted that a plain editor has no note for a `--` line, which is now the engine's own comment and drawn as one; the other compared the whole completion answer, which now also lists the functions. Both were rewritten to the new behaviour, and the completion test gained the new places a value is typed (after `HAVING`, a comparison, an operator, inside a call) and the two where no function is offered (`ON`, `BY`).

After that: `pnpm check` exit 0; `pnpm build` passed; `pnpm exec playwright test` 63 passed; `cargo clippy --locked --all-targets -- -D warnings` and `cargo fmt --check` clean; `cargo test --locked` 104 passed.

## Checks not run

The two live tests that need CI's binary and sidecar. No desktop capture.

## Not built

Stored function names offered after `fn:`. A live run from Connectome of a query that calls a stored function which exists. A guide article for the new clauses in the Documentation view.
