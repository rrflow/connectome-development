# One declaration of where a file goes, and a gate that holds it

**Status:** built
**Date:** 2026-12-28

## Why

Owner, 2026-12-27: "established predictable file folder patterns well organized and nested
taxonomy so i can truly extend with clear patterns and clear components". Owner, 2026-12-28, on
the three points the research left open: "we can have it configurable and do never, lets add the
suffixes and shared was suppose to be common and not really used until proven cross cutting
boundaries of 2 or more are requesting it as we prefer clear self-describing nested by taxonomy
boring and predictable".

Connectome had two rule files that disagreed (`src/features/GOVERNANCE.md` and the engine
framework's section 1.5), a root index naming four rule files that do not exist, and a script
that checked two of the rules.

## What it does

1. **`structure.json`** declares the layers and what each may import, that a feature never
   imports another (one value, `never`; `through-index` is the other), that cross-cutting code
   needs two boundaries using it, what each kind of file is named, and the 12-file folder limit.
2. **`scripts/structure.mjs`, `scripts/check-structure.mjs`** enforce it in `pnpm check`. They
   name no folder themselves.
3. **`structure-baseline.json`** lists the 205 breakages in the tree on this day: 94 names, 80
   upward imports, 23 cross-cutting files with fewer than two users, 8 index files. A breakage not
   listed fails. A listed one that no longer holds fails until `--shrink` removes it.
4. **`STRUCTURE.md`** is the one page of rules. `src/features/GOVERNANCE.md` and
   `scripts/check-architecture.mjs` are removed; the root index's four dead rows are one row.

No source file moved or was renamed. No screen changed.

## Evidence

| What | Result |
|---|---|
| `scripts/test-structure.mjs` | 9 passed. One of them failed first and found a fault in the gate: a feature's entry imported by its folder's name was not recognised |
| The old script's three rules replayed as tests | feature to feature; a lower layer importing a feature; a folder over 12 files: all reported |
| A probe file in `features/query` importing `features/access` | the gate failed with `feature | src/features/query/structure-probe.ts | imports features/access`; removed, it passed |
| `pnpm check` | pass |

## Not done

- Nothing on the baseline is repaired. 205 remain.
- The folder is still named `shared`. The owner said on this day it "was suppose to be common";
  the engine repository's `AGENTS.md` bans both names for engine code. The name is one value in
  the declaration and is left as it is until the owner settles which.
- A component reading no data, and a section reading it, is written down and not checked: no file
  carries `.page` or `.section` yet.
- Style recipes are a reserved name only.
- The order of the layers below `features` is the session's reading of the present tree, not the
  owner's words.
- Browser and native suites were not run: no source file changed.
