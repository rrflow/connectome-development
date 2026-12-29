# One screen that shows the engine's parts at work

**Status:** built
**Date:** 2026-12-29

## Why

Owner, 2026-12-29, on seeing the preview build: "this ui is awful ... none of this is user friendly
vibe coder friendly while offering drill down and none of this is clearing showing it running like a
true DB and engine ... i should see this working as a true deconstuucted AI optimzied engine where i
have lsm turboquant, bm25, hnsw, mtree all of that installed properly setup and truly working as
one".

The Engine area had five tabs of counters in the engine's own vocabulary ("change cursor",
"separate coordinate"). Nothing showed the parts together, nothing showed text or vector search, and
nothing said in plain words whether a part was set up, working or idle.

## What was read first

`src/routes/runtime/$id/engine/cursor.tsx` and `route.tsx`; `src/features/engine/components/`
`EngineTab.tsx` and `model.ts` whole, `Parts.tsx` to line 110, `engine.module.scss`; the shapes in
`src/rrflow/session.ts` and `src/rrflow/client/query-indexes.ts` the board reads. Not read:
`StorageTab.tsx`, `CursorRail.tsx`, `EngineLayer.tsx`, and the LSM, KV and CLD tabs' own code.

## What changed

| Where | What |
|---|---|
| `src/features/engine/components/board.ts` | the board's words, with no screen in them: ten parts, each with what it is for, a state, what the numbers say now, and why when it is idle, off or missing |
| `src/features/engine/components/EngineBoard.tsx` | "The engine at work": one sentence over all parts, then one card for each; a card opens the view that shows the part in full |
| `EngineTab.tsx` | the board is the first thing on One engine; the section that was there is below it, unchanged |
| `src/routes/runtime/$id/engine/cursor.tsx` | which view each card opens |
| `src/rrflow/metrics.ts` | the measurements call, moved from `devkit` so the Engine area may use it (a feature may not import `devkit`); `devkit/developer.ts` passes it on |

## The ten parts, and where each statement comes from

| Card | Engine's name | From |
|---|---|---|
| Transactions | rrflowTX | `metrics-read`: writes given a turn, waiting now, longest wait |
| Write-ahead log | WAL | storage read: entries written, bytes kept |
| Hot store | rrflowLSM | storage read: keys in memory, files on disk, flushes and compactions |
| Cold store | rrflowCLD | storage read: on or off, files, how far it covers, why it stopped |
| Records and relations | rrflowDB | the graph's totals and the latest change |
| Queries | rrflowQL | the page's own test query and the index list |
| Text search | BM25 | the index list: text indexes, their entries, any still building |
| Vector search | HNSW | vector collections and published artifacts |
| Compact vectors | TurboQuant | the same |
| Metric tree | M-tree | nothing: the engine has none, and the card says "Not built yet" |

A state is one of: Working now (something moved since the last look), Ready, Nothing to work on yet
(with the reason), Switched off, Not built yet, No reading. A number the engine did not report is
"No reading", never zero.

## Checks

- `node --test scripts/test-engine-board.mjs`: 7 passed
- `pnpm check`: pass; `pnpm build`: pass
- `pnpm exec playwright test`: 110 passed, 1 skipped (one new: the ten cards, the missing part, a
  card opening its view)
- every view against the capture before this change: 38 of 38 identical. **This says nothing about
  the page that changed**: see below.

## Found on the way

The every-view capture draws the Engine tabs, and every other view that reads through the desktop
process, as the notice that they need the desktop app. So the comparisons of 2026-12-28 and
2026-12-29 proved those views' notices unchanged, not the views. It is written into
`tests/visual/README.md`. The views themselves were covered then, as now, by the smoke tests that
give them a stand-in engine.

## Not done

- Not opened in the desktop application by this session, and not seen on a loaded project.
- The cards show totals and the change since the last look, not a moving picture over time.
- HNSW and TurboQuant will read "Nothing to work on yet" on a loaded project until vectors are
  supplied; M-tree until it is written. The board says so; it does not fix either.
- The section below the board keeps its earlier wording.
- No view of rrflowDB of its own.
