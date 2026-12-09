# Copy highlighted code: the highlight tool returns, authored for RRFlow

**Status:** active landing evidence
**Owner:** the native RRFlow client work, after pull request 144

## Change brief

**Baseline:** the layered layout branch at `547084dd` (pull request 144, in CI), which builds on pull request 143.

**Why:** the owner, 2026-12-07, asked for the inherited client's code to be authored as RRFlow and taken out of Connectome. The row "Highlight Tool modal" was partial: the inherited tool was removed with the inherited client (commit `f2eb8e18`) because it formatted through the inherited query package, and nothing replaced its paste-and-copy step.

**Current behaviour:** code blocks colour rrflowQL and other languages and copy plain text. Nothing copies code with its colours.

**Target:**
- Command palette > Tools > Copy highlighted code opens the tool. The inherited one was hidden behind an intent and a feature flag; this one is listed.
- Paste code. Pick its language, Dark or Light, and the Default or Vivid syntax theme. Format rrflowQL with the Query view's own layout.
- The preview shows exactly what is copied.
- Copy puts highlighted HTML with inline colours on the clipboard, with plain text beside it. Where the window's clipboard takes text only, it copies plain text and says so.

**Failure oracle:**
- a character of the code is lost, reordered or left unescaped in the HTML;
- rrflowQL is coloured by anything but the one rrflowQL language;
- Format changes anything but whitespace, or moves a query's note;
- the shell imports a feature (architecture gate);
- a type check, lint, unit test or file-size check fails.

**Stop conditions:** none reached.

**Research decision:** none. The colours are the app's own syntax themes (`createStyleHighlighter` in `src/editor/core/theme.tsx`, which nothing used before), applied with `@lezer/highlight`'s `highlightTree` over CodeMirror's syntax tree.

**Trace and debugging decision:** none.

## Verified for the record

*Changed:*
- `src/editor/core/highlight-html.ts` (new): `highlightHtml(code, language, highlighter, colors)` and `escapeHtml`.
- `src/shell/components/App/modals/highlight.tsx` (new): the tool. It is mounted in `src/shell/components/App/index.tsx`, opened by the new intent `open-highlight-tool` (`src/shared/util/platform/intents.tsx`) and listed in the palette (`src/providers/Commands/commands.tsx`).
- `src/editor/rrflowql/engine/format.ts`: `layoutChanges` and `layoutScript`, moved from the Query view's `formatScript`, so the shell formats without importing a feature. `src/features/query/services/format.ts` now uses `layoutChanges`; its behaviour is unchanged.
- `src/components/CodeBlock/index.tsx`: `useLanguageExtension` is exported, so the tool loads languages the way code blocks do.
- `scripts/test-highlight-html.mjs` (new, in `npm run check`): five tests covering escaping, inline colours with the text kept whole, rrflowQL colouring, plain copying of an uncoloured language, and Format laying out queries while keeping a query with a note as written.
- `tests/smoke/highlight-tool.spec.ts` (new): opens the tool from the palette, types rrflowQL, expects a coloured preview, formats it and expects Copy enabled.

*Ledger:* "Highlight Tool modal" moves from partial to native. Of 348:

| Status | Rows | Before |
| --- | --- | --- |
| Native | 169 | 168 |
| Partial | 52 | 53 |

156 are not yet native.

*Local verification (Linux):* `npm run check` and `vite build` passed.

## Checks not run

- No live RRD proof: the tool makes no engine call.
- The render smoke test was not run locally because Playwright browsers are not installed here; CI runs it.
- Pasting the copied HTML into another program was not tried. The smoke test does not press Copy, because headless clipboard permissions vary.
