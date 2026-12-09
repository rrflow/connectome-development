# The API reference remembers its table; its topic families fold

**Status:** active landing evidence
**Owner:** the native RRFlow client work, after pull request 141

## Change brief

**Baseline:** `main` at `da5ba003` (pull request 141 merged); the branch started at `11fc4c39` and merged `main` before the ledger update.

**Why:** the owner, 2026-12-07, asked for the inherited client's code to be authored as RRFlow and taken out of Connectome. Two Documentation rows were partial with UI-only gaps:
- the table picker forgot its choice between visits;
- the topic list's families could not be folded, and the list had no top fade strip.

**Current behaviour:**
- The guide's table choice lived in component state and reset on every visit.
- The topic list drew each family as a fixed label over a flat list.

**Target:**
- The choice is kept on the saved connection (`Connection.docsTable`), so a later visit opens on the same table; a table that is gone still falls back to the first.
- Each family header is a button with a chevron and `aria-expanded` that folds its topics. A family that holds the active topic stays open, as the inherited list auto-expands.
- Once the list is scrolled, a 24 px fade masks its top.

**Failure oracle:**
- the picker opens on the first table after a table was chosen and the view left;
- a family that holds the active topic can be folded away;
- a type check, lint, unit test or file-size check fails.

**Stop conditions:** none reached.

**Research decision:** none. No upstream source was read.

**Trace and debugging decision:** none.

## Verified for the record

*Changed:*
- `src/shared/types.tsx`: `Connection.docsTable`.
- `src/features/documentation/components/TableGuide.tsx`: reads and writes the choice through the config store's `updateConnection`.
- `src/features/documentation/components/DocumentationView.tsx` and `src/routes/runtime/$id/system/api.tsx`: pass the connection id to the guide.
- `src/features/documentation/components/TopicList.tsx` (new): the folding topic list, moved out of `OperationReference.tsx`, which keeps the scroll-spy and jump and drops under the file-size limit.
- `src/features/documentation/components/style.module.scss`: the fade and the family header.
- `tests/smoke/documentation.spec.ts`: after choosing `links_to`, leaves for another System tab, comes back and expects the picker to read `links_to`.

*Ledger:* "Docs: topic list with scroll-spy and jump" and "Docs: Tables section — table picker" move from partial to native. Of 348:

| Status | Rows | Before |
| --- | --- | --- |
| Native | 167 | 165 |
| Partial | 54 | 56 |

158 are not yet native.

*Local verification (Linux):* `npm run check` and `vite build` passed.

## Checks not run

- No live RRD proof: the change makes no new engine call. The guide still reads the schema through `RrdSessionClient.schema()`, as before.
- The render smoke tests (Playwright) were not run locally because the browsers are not installed here; CI runs them, including the new revisit check.
- No window capture of the folded list or the fade.
