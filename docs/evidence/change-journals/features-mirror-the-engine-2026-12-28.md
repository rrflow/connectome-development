# The features are regrouped into the areas of a project, each named for the Rust it shows

**Status:** built
**Date:** 2026-12-28

## Why

Owner, 2026-12-28: "we should be first working with proven platform industry plumbing and
scaffolding to get this built out, and we should not worry about share or common until we can
prove we have crosscutting demands for it ... we want the library to have designated nested folder
structure and then colocated code with the actual feature rendering", and: "we should have it
clear where this is rust this is connectome which should parallel the rust scaffolding for
understanding and align with self-describing names".

The routes were already grouped by area (access, activity, engine, knowledge, query, reasoning,
system, overview). The code was not: 34 folders sat flat under one feature named `runtime`, with
ten more features beside it, so "a feature never imports another" checked almost nothing.

## What it does

1. **Nine areas.** `src/features/<area>/<view>/`, the same areas the routes use, each named for
   the part of the engine it shows. `STRUCTURE.md` has the table. 245 files moved; none renamed.
2. **`src/project/`**, a layer below the features, holds what two or more areas use: the open
   project's session, frame, view gate, guides, live changes, graph and record inspector, and the
   storage pipeline that both the engine and the reasoning area draw.
3. **Cross-cutting code with one user went to that user**: 21 files left `src/shared/` for the
   area, the project layer, the shell or the app that alone uses them. None is left with fewer
   than two users.
4. **Six nested entry files are gone**; their six routes import the file that holds the view.
5. **The gate's cross-cutting rule is corrected**: a file that other cross-cutting code uses is
   that code's support and is not counted. Without that, a file needed by legitimate
   cross-cutting code had no place it was allowed to be.
6. **The list of breakages went from 205 to 164**: 94 names, 62 upward imports, 8 index files.

One code change is not a move. `records-tab.tsx`, 1,016 lines against a limit that only lets it
shrink, grew by five when an import path got longer. Its three query-building functions moved to
`record-queries.ts` beside it, and it is 1,004 lines.

## How it was done

By two scripts kept in the session's scratch folder, not in the repository: one moves folders and
rewrites every import and path string from one table of old and new paths; the other sends each
single-user cross-cutting file to its user and repeats until none is left. Four passes of the
second were needed, because moving one file left its neighbours with one user.

Faults met and repaired on the way: the path rewrite also changed the made-up paths inside two
test files, which were restored; 19 imports written with a file extension for plain Node had
become alias imports Node cannot resolve, and were made relative again; one older check scanned
the removed folder by name.

## Evidence

| What | Result |
|---|---|
| `tsc --noEmit` | no error |
| `pnpm check` | pass, with the structure gate at 164 recorded, none new |
| `scripts/test-structure.mjs` | 10 passed |
| `pnpm build`, then the whole browser suite | 107 passed |
| Native side | three comments that named old paths corrected; no code changed; not rebuilt |

## Not done

- No file is renamed: the 94 names on the list are next.
- 62 files still import a layer above them, most of them cross-cutting code that reads the engine
  client; each needs a look, not a script.
- No `.page` or `.section` file exists yet, so the rule that a component reads no data is still
  unchecked.
- The areas' names follow the routes. Whether `overview` and `workspace` are the right words is
  the owner's to say.
- The order and contents of `src/project/` are the session's reading of who uses what, not the
  owner's words.
- The native suite and the live engine tests were not run.
