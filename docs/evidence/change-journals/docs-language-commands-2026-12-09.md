# The command palette opens the API reference in a chosen language

**Status:** active landing evidence
**Owner:** the native RRFlow client work, after pull request 150

## Change brief

**Baseline:** the per-project diagram choices branch (pull request 150, in CI), which builds on pull requests 144 to 149.

**Why:** the owner, 2026-12-07, asked for the inherited client's code to be authored as RRFlow and taken out of Connectome. Row "Docs: command-palette language switch" was marked as possible with no native UI: no command reached the native API reference or changed its example language.

**Current behaviour:** the example language changes only in the reference's or the table guide's own selector. The language list lives inside the documentation feature, which shared code may not import.

**Target:**
- With a project open, the palette's "API reference" group offers "Show API examples in <language>" for each language RRFlow ships a client for: CLI, TypeScript, Python, Go, Java and .NET.
- Running one saves the documentation language and opens the project's API reference, whose examples and the table guide's show that language.
- The language list has one owner in shared code, `src/shared/config/example-languages.ts`, read by the reference, the table guide, the request examples and the commands.

**Failure oracle:**
- a command opens another view, or the reference shows another language;
- a language RRFlow ships no client for is offered;
- a type check, lint, unit test, architecture check or build fails.

**Stop conditions:** none reached.

**Research decision:** none.

**Trace and debugging decision:** none.

## Verified for the record

*Changed:*
- `src/shared/config/example-languages.ts` (new): `ExampleLanguage`, `EXAMPLE_LANGUAGES`, `exampleLanguage`, moved from `operation-examples.ts`.
- `src/features/documentation/`: `OperationReference.tsx`, `TableGuide.tsx`, `operation-examples.ts`, `request-examples.ts` import the moved list.
- `src/providers/Commands/project-commands.tsx`: `docsCommands`; `commands.tsx` adds the group when a project is open.
- `tests/smoke/documentation.spec.ts`: one smoke test; `scripts/test-documentation.mjs` imports the moved list.

*Ledger:* "Docs: command-palette language switch" is native. Rust, PHP and C, which the inherited group offered, are not: RRFlow ships no client in them. Counts: 172 native, 51 partial, 153 not yet native out of 348 (12 possible with no native UI, 5 missing, 85 need engine work, 23 not applicable).

*Local verification (Linux):* `npm run check` and `vite build` passed.

## Checks not run

- The new smoke test was not run here: Playwright browsers are not installed. CI runs it.
- No live RRD proof: the commands make no engine call; the reference's catalogue read is unchanged.
