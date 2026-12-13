# A Parameters view over the engine's stored parameters

**Status:** active landing evidence
**Owner:** the native RRFlow client work; the Connectome half of the engine's rrflowQL package Q4 (engine branch `ql/stored-parameters-20261213`)

## Change brief

**Baseline:** branch `feat/rrflowql-expressions-native-20261213` at `ea0ab8a` (pull request 172), itself on `main` at `9218a143`.

**Why:** the owner, 2026-12-07: a named parameter is kept by the engine, not in Connectome's configuration. The owner, 2026-12-12: an engine capability lands with what uses it. The engine now keeps parameters with the schema.

**Current behaviour:** Connectome has no Parameters view. The inherited one was removed with the inherited client; nine ledger rows say the engine cannot do it.

**The plan, made before any change:**

| What a person does | Engine means | In this package |
|---|---|---|
| See the parameters, search, count, refresh | `FROM schema:parameter` | yes |
| Make one, with a legal name | `PARAM name VALUE value` in a program | yes |
| Copy one under a new name | the same | yes |
| Type a value | the statement's own value syntax | yes, as text with examples; a typed editor is not built |
| Check before saving | the same program ending in `CANCEL` | yes |
| Describe one | `DESCRIPTION "text"` | yes |
| Save, revert, see a refusal | `COMMIT`; the engine's sentence | yes |
| Remove one | `DROP PARAM name` | yes, after asking |
| Copy `$name` | none | yes |
| Use one in a query | the engine reads it when no value is sent | yes; the Query view offers the stored names after `$` |
| Give one a permission | none exists | no: recorded as an engine gap |

**No new native command.** The view uses the two the Query view already uses, `rrd_query` and `rrd_query_program`, so what it sends is exactly what a person could type.

**Placement:** `src/features/schema/` (the feature the framework names for schema subjects): `services/parameters.ts` holds the rules and imports nothing; `components/ParametersView.tsx` the screen; the route is `src/routes/runtime/$id/workbench/parameters.tsx`, under Labs beside Functions. Registered in `src/rrflow/views.ts` with `query-execute` to read and `query-transaction-execute` to change.

**Stop condition:** a value typed in the view could end the statement and start another. `valueTextProblem` refuses a `;` outside a string and an unclosed string before anything is sent; tested in `scripts/test-parameters.mjs` and in the smoke test with `0.25; DROP PARAM tax_rate`.

## Verified for the record

*Live proof:* `RRFLOW_BIN=<engine 644fcc84> cargo test -- --ignored`: 44 of 46 passed, the two others needing CI's stamped binary and staged sidecar. The new test, on a freshly installed and served engram: a `CANCEL` program is read back in canonical form and writes nothing; a bare word as a value is refused in the engine's words; three `COMMIT` programs write a number, a list and a valid time; the list query returns the three with their types and text; a query takes its valid time, a list after `IN` and a count from them; a list sent with the query wins; after `DROP PARAM` the name is missing and a second drop is refused.

*A weak assertion, said plainly:* the live test checks that the query using the stored list returns no more rows than the query without the filter. It does not know which groups the fixture holds, so it does not prove the right rows; the engine's own tests do that with values worked out by hand.

*An existing live test changed:* `a_query_parameter_is_bound_refused_unbound_and_typed_by_the_contract` asserted that a list never leaves the client. A list is a parameter value now; the test asserts that the engine refuses it where a list does not fit, as a valid time.

*Other checks:* `scripts/test-parameters.mjs` 6 tests; `tests/smoke/parameters.spec.ts` 3 tests (list, search, check, refusal, save, revert; make, duplicate, remove; the Query lab offers a stored name).

*A bug found before it shipped:* the view first read each row's display text. The native layer returns two things for a value: display text, cut at 2,048 bytes and spelling an absent value "null", and the typed value whole. A parameter with no description would have shown the word null, and a long value would have been cut and then saved back cut. The smoke harness hid it by answering with typed values where display text goes. The view now reads the typed values (`parametersOf`), the harness answers both as the native layer does, and the pure test holds a row whose display text is wrong on purpose.

*Offering the names:* the Query view reads the stored names once for a session through `src/rrflow/client/query-parameters.ts` (a feature may not import another feature, so the shared read lives in the client layer) and offers them after `$`. The Parameters view refreshes that read when it saves or removes one. Smoke: typing `$ta` in a new query offers `$tax_rate` with no variable in the pane.

*Ledger:* six rows become native, three partial, of the nine that said the engine cannot do it; the variables-pane row loses its engine gap.

*Carried from pull request 172:* one smoke test failed once in a whole run after that pull request was re-pinned and passed in the two runs after it; its name was not kept. It is the third such single failure in two days and is not explained.

## Regression evidence

The whole suites were run before the push. `pnpm check` failed twice first, each time for a rule this change broke and each time fixed in the change: the view was 411 lines against a 400-line limit, so its two dialogs moved into `ParameterDialogs.tsx`; and a ledger row cited a path that is in the engine's repository, not this one. When the stored names were added to the Query view it failed a third time: the client folder may hold 12 files and a new one made 13, so the shared read went into `query-parameters.ts`, where the other parameter helpers are, and the Query pane's part went into a hook to keep the pane under 400 lines.

After that: `pnpm check` exit 0; `pnpm build` passed; `pnpm exec playwright test` 66 passed in one whole run; `cargo clippy --locked --all-targets -- -D warnings` and `cargo fmt --check` clean; `cargo test --locked` 104 passed.

## Checks not run

The two live tests that need CI's binary and sidecar. No desktop capture.

## Not built

A typed value editor. Stored names shown in the Query view's Variables pane. A guide article. A permission for one parameter.
