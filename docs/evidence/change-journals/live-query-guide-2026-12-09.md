# The Documentation guide shows a live poll on the project's own table

**Status:** active landing evidence
**Owner:** the native RRFlow client work, after pull request 156

## Change brief

**Baseline:** the full-text guide branch (pull request 156), which carries pull request 155.

**Why:** the owner, 2026-12-07, asked for the inherited client's code to be authored as RRFlow and taken out of Connectome. The row "Docs: Tables section — live query example" was possible with no native UI: the engine has live polls and subscriptions, and the guide showed neither.

**Current behaviour:** the table guide shows how to read, filter, search and write a table, but not how to follow its changes.

**Target:**
- A "Follow changes with a live poll" article for every table the engine reads by rows: query-live-poll over the same read as the rows article, from after_cursor 0, built from the engine contract's PollLiveQuery and checked by its validation.
- The live process test sends it as printed, then resumes it from the baseline's cursor after the guide's write.

**Failure oracle:**
- the engine refuses the poll as printed, the baseline does not list the fixture's documents as added, or the resumed poll lists anything but the written record;
- the golden requests file differs from what the native layer builds;
- a type check, lint, unit test or build fails.

**Stop conditions:** none reached.

**Research decision:** read the engine contract at the pinned revision 72630086 (`PollLiveQuery`, `LiveQueryDeltaResult`, the `query-live-poll` catalogue entry, `MAX_LIVE_QUERY_DELTA_ROWS` 100000 and `MAX_LIVE_QUERY_WAIT_MS` 5000) and the engine's live-query reference: a poll from cursor zero is the baseline; a resume sends the same result identity version; the caller advances only to `through_cursor`.

**Trace and debugging decision:** none; the live test passed on its first run.

## Verified for the record

*Changed:*
- `src-tauri/src/rrd/client/documentation.rs`: the `live` call, `LIVE_DELTA_ROWS` 256.
- `src-tauri/src/rrd/client/documentation/tests.rs`, `src-tauri/src/rrd/client/process/documentation.rs`, `src/rrflow/fixtures/documented-calls.json` (regenerated with `CONNECTOME_WRITE_GOLDEN=1`).
- `src/features/documentation/services/guide.ts` (one article), `scripts/test-documentation.mjs`, `tests/smoke/documentation.spec.ts`.

*Live proof:* `RRFLOW_BIN=<engine 72630086> cargo test the_documented_requests_work_as_written_against_a_live_engram -- --ignored` passed (1 passed, 10.13 s): the baseline listed 8 documents as added; the resumed poll listed 1 added (`record:document:example-1`), 0 updated, 0 removed.

*Ledger:* the live query row is partial: the poll is native in the guide; a worked subscription example over the socket is not. Counts: 173 native, 54 partial, 152 not yet native out of 348 (8 possible with no native UI, 5 missing, 85 need engine work, 23 not applicable).

## Checks not run

- The smoke test was not run here: Playwright browsers are not installed. CI runs it. Its expected texts were checked by rendering the fixture's request with `requestExamples`.
- A poll with a nonzero `wait_timeout_ms` was not sent.
