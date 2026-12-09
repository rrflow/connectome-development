# The Documentation guide shows full-text search on the project's own table

**Status:** active landing evidence
**Owner:** the native RRFlow client work, after pull request 155

## Change brief

**Baseline:** the reference introduction branch (pull request 155), which carries pull requests 150 and 153.

**Why:** the owner, 2026-12-07, asked for the inherited client's code to be authored as RRFlow and taken out of Connectome. The row "Docs: Schema > Analyzers and Concepts > Full-text search articles" was possible with no native UI: the engine has BM25 indexes and MATCH, and the guide showed neither.

**Current behaviour:** the table guide shows session, schema, rows, fields, filter and the three-step write. Nothing shows how to index a property for words or search by them.

**Target:**
- After the filter article, for a record table with a text property: "Index a property for full-text search" (query-index-ensure, kind bm25, the default full_text analysis written out) and "Search by words" (WHERE <property> MATCH "example").
- Both built by the native layer from the engine contract's own types and checked by its validation, like every other guide request, and printed in every client language.
- The live process test sends both as printed: the search finds nothing before the guide's write and the written record after it, from the commit-maintained index, with its score and highlight.

**Failure oracle:**
- the engine refuses either request as printed, the search does not find the written record, or the engine reads every document instead of using the index;
- the golden requests file differs from what the native layer builds;
- a type check, lint, unit test or build fails.

**Stop conditions:** none reached.

**Research decision:** read the engine contract at the pinned revision 72630086: `EnsureQueryIndex`, `QueryIndexKind::Bm25`, `QueryFullTextConfiguration` and its defaults, the `query-index-ensure` catalogue entry, the engine's own BM25 index test, the BM25 execution path, and the MATCH rules in the engine's multi-model query reference (one MATCH, top-level AND only, ORDER BY refused). The engine returns `_score`, `_matched_terms`, `_highlight_offsets` and `_highlight` on each row, so the ledger's earlier "no highlight or score" claim was wrong and is corrected.

**Trace and debugging decision:** the first live run failed in the test, not the engine: `_highlight` comes back as a typed value, `{"type":"string","value":"<em>example</em>"}`. The assertion reads its `value`.

## Verified for the record

*Changed:*
- `src-tauri/src/rrd/client/documentation.rs`: `search_index` (index id `<table>-<property>-search`, skipped when that is not a canonical id or the table holds no records) and the `search-index` and `search` calls.
- `src-tauri/src/rrd/client/documentation/tests.rs`, `src-tauri/src/rrd/client/process/documentation.rs`, `src/rrflow/fixtures/documented-calls.json` (regenerated with `CONNECTOME_WRITE_GOLDEN=1`).
- `src/features/documentation/services/guide.ts` (two articles), `scripts/test-documentation.mjs`, `tests/smoke/documentation.spec.ts`.

*Live proof:* `RRFLOW_BIN=<engine 72630086> cargo test the_documented_requests_work_as_written_against_a_live_engram -- --ignored` passed (1 passed, 20.26 s). The plan selected `commit_index:document-group-search` ("commit-maintained postings rank every current document"), the row's `_score` was 1.89711998488588129 and its `_highlight` was `<em>example</em>`.

*Ledger:* the full-text row is partial: the guide is native; an index list or ensure surface outside the guide is not. Counts: 173 native, 53 partial, 152 not yet native out of 348 (9 possible with no native UI, 5 missing, 85 need engine work, 23 not applicable).

## Checks not run

- The smoke test was not run here: Playwright browsers are not installed. CI runs it. Its expected texts were checked by rendering the fixture's two requests with `requestExamples`.
- Only the default analysis was sent live; stop words, folding and the English stemmer were not.
