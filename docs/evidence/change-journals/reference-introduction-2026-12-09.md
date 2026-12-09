# The Documentation view introduces RRFlow's clients and links the engine's references

**Status:** active landing evidence
**Owner:** the native RRFlow client work, after pull request 153

## Change brief

**Baseline:** the palette language commands branch (pull request 153), which carries pull requests 145 to 150.

**Why:** the owner, 2026-12-07, asked for the inherited client's code to be authored as RRFlow and taken out of Connectome. Rows "Docs: introduction article with language tile picker" and "Docs: 'Learn more' external links section" were possible with no native UI: the native reference had no introduction, no language tiles and no outbound links.

**Current behaviour:** the Documentation view starts with the table guide and the API reference; the language is chosen in a select; nothing links to the engine's own references.

**Target:**
- A Clients section opens the view: what a client is, a tile per language RRFlow ships a client for that sets every example's language, and "Visit the <language> reference" opening that client's reference in the engine's public repository.
- Learn more links the engine's reference index, rrflowQL and the SDK index.
- Every link is a path under `docs/reference/` in `rrflow/rrflow-development`, held in `src/shared/config/example-languages.ts`.

**Failure oracle:**
- a tile does not change the reference's language, or a link opens a path the engine repository does not have;
- a type check, lint, unit test or build fails.

**Stop conditions:** none reached.

**Research decision:** the nine linked paths were checked against the engine repository's `origin/main` at 62ad27e on 2026-12-09; each exists.

**Trace and debugging decision:** none.

## Verified for the record

*Changed:*
- `src/shared/config/example-languages.ts`: `ENGINE_DOCS`, each language's `docs` path, `ENGINE_REFERENCES`.
- `src/features/documentation/components/ReferenceIntroduction.tsx` (new), `DocumentationView.tsx`, `style.module.scss` (`.languageTile`).
- `scripts/test-documentation.mjs` (one test) and `tests/smoke/documentation.spec.ts` (one smoke test).

*Ledger:* "Docs: 'Learn more' external links section" is native. "Docs: introduction article with language tile picker" is partial: the tiles show names, not logos. Counts: 173 native, 52 partial, 152 not yet native out of 348 (10 possible with no native UI, 5 missing, 85 need engine work, 23 not applicable).

*Local verification (Linux):* `npm run check` and `vite build` passed.

## Checks not run

- The smoke test was not run here: Playwright browsers are not installed. CI runs it.
- The links were not opened in a browser; their paths were checked with `git cat-file -e` against the engine repository.
- No live RRD proof: the section makes no engine call.
