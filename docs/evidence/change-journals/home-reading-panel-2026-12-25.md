# Home says how far the engine has come in reading the project

**Status:** built; run on a real project
**Date:** 2026-12-25

## Why

The development version was run on a clone of the rrflow repository on 2026-12-24 (engine pull
request 673). Two of the faults that run found are about what a person sees: for two minutes after
a project opens nothing says the engine is listing its files, and Home showed "1 records in view"
while the engine had read 600 files (engine POAM-105, items 25 and 26).

## What it does

1. **A panel at the top of Home, "Reading this project".** It names what the newest reading pass is
   doing in plain words (connecting, listing the files, reading the files, finished, paused,
   stopped, cancelled) and when the pass last changed.
2. **Three numbers once a file is read:** files read, symbols found, chunks to search; and, when
   there are any, files the parser refused and files a later pass tries again.
3. **It asks the engine, on what the engine already has.** The pass comes from the job list the
   Runs view reads. The numbers come from one rrflowQL read over the engine's per-file records,
   grouped by status (`src/features/runtime/home/reading.ts`); the engine answered it in 0.3 s on
   553 files, where counting the symbol records themselves timed out. The file table exists only
   from the first file read and a query on it is refused before that, so the panel reads the schema
   registry first and asks for numbers only once the table is there.
4. **Refresh.** The pass is asked for every 10 seconds; the numbers are asked for again each time
   the pass moves on. An answer this build cannot read (an unknown file status, a count that is
   not a whole number) is shown as a failure, not as zero.

No engine change was needed and none was made.

## Evidence

| What | Result |
|---|---|
| Real run: preview build, debug engine at `88beae4d4`, fresh clone of rrflow (engine `scripts/dev/real_project/app_run.mjs`, 7 minutes) | 20 s after opening Home said "Connecting to the project", then "Listing the project's files"; from 254 s it said "Reading the files" and counted up at every look, to 595 files, 25,841 symbols, 5,725 chunks at 578 s |
| `scripts/test-project-reading.mjs` | 5 pass |
| `tests/smoke/connectome.spec.ts`, new test for the panel | pass; whole browser suite 105 pass |
| `pnpm check` | pass |

## Not done

- The card "Records & relations" on Home still says "1 records in view": it reads the diagnostic
  snapshot, which is cached for the whole session. Not changed here.
- No "of how many": the engine does not say how many files a pass will read before it has read
  them.
- Between the first pass (connect, list) and the second (which reads), Home says "Finished" with
  "No file has been read yet." for up to 30 seconds. Both are what the engine reports.
- Not run: the release build; a run to the last file; the Rust tests (no Rust changed).

## Later the same day: a refused refresh no longer hides the reading

A run of 90 minutes on a fresh clone showed the panel replace its numbers with a red error for one
look: "RRD API 409 Conflict: storage conflict: control state changed during attunement discovery;
read a new page". The engine refuses a job list now and then while it writes; the next refresh
succeeds.

The panel now keeps the last answer on screen when a refresh fails, and says in one line that the
refresh failed, when the reading on screen is from, and what the engine said. The red error is left
for the case where the engine has never answered.

| What | Result |
|---|---|
| New browser test: the mocked engine refuses the job list | the panel keeps "Finished" and shows the one-line note; no red error |
| Browser suite | 106 pass |
| `pnpm check` | pass |

Not run on a real engine: the refusal could not be provoked on demand.

In the same run the engine read the whole repository, 1,617 source files, in about 25 minutes and
learned an edit made while it read (engine POAM-105).
