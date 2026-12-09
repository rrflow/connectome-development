# The table designer's sections open independently and are remembered

**Status:** active landing evidence
**Owner:** the native RRFlow client work, after pull request 145

## Change brief

**Baseline:** the highlight tool branch at `e55008fa` (pull request 145, in CI), which builds on pull requests 143 (merged) and 144.

**Why:** the owner, 2026-12-07, asked for the inherited client's code to be authored as RRFlow and taken out of Connectome. The row "Accordion sections remembered" had no native UI: the native table editor was one long page, and the app-wide `openDesignerPanels` setting it inherited was read by nothing.

**Current behaviour:** the table designer shows name, model, relation ends, fields and the statement on one page, always open.

**Target:**
- Three sections that open independently: General (name, model, and a relation's ends and limits), Fields (with the count in its title) and The statement sent.
- The open set is remembered app-wide in `openDesignerPanels`. The default is General and Fields.
- On load, the inherited drawer's other section names are dropped.
- Problems, the live-row note, check and save results, and the action buttons stay outside the sections, so a closed section never hides them.

**Failure oracle:**
- a section's open state is lost when the designer closes or the app restarts;
- an inherited section name survives loading;
- a closed section hides a problem or a save result;
- a type check, lint, unit test or file-size check fails.

**Stop conditions:** none reached.

**Research decision:** none.

**Trace and debugging decision:** none.

## Verified for the record

*Changed:*
- `src/features/runtime/designer/table-editor.tsx`: the three sections. It grows from 343 to 388 lines, under the 400-line limit.
- `src/shared/types.tsx`: `DesignerPanel`; `openDesignerPanels` is typed by it.
- `src/shared/util/config/defaults.tsx`: the default is General and Fields.
- `src/shell/stores/config.tsx`: the setter takes `DesignerPanel[]`.
- `src/shared/util/config/migrator.ts`: keeps only the three native section names.
- `scripts/test-config-migration.mjs`: two tests. One drops the inherited section names; the other checks that the schema diagram layout from pull request 144 loads as a known layout.

*Ledger:* "Accordion sections remembered" moves from "engine has it, no native UI" to native. Of 348:

| Status | Rows | Before |
| --- | --- | --- |
| Native | 170 | 169 |
| Engine has it, no native UI | 13 | 14 |

155 are not yet native.

*Local verification (Linux):* `npm run check` and `vite build` passed.

## Checks not run

- No live RRD proof: the change makes no engine call.
- No render smoke test opens the table designer, and Playwright browsers are not installed here.
