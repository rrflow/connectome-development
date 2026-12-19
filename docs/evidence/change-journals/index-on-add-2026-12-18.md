# A project added from Connectome is read and kept up with

**Status:** built; the engine is pinned at `dd811a34`
**Date:** 2026-12-18

## Why

Owner, 2026-12-17: "why the fuck can not run this product as if it was installed on my machine and
then add the fucking rrflow project itself and see it actually properly create its vector db". Run on
the real repository, the engine could list a project's files and parse its code, and Connectome never
asked it to: it installed every project without permission to read its source and without the policy
that keeps it current. That is item 2 of the engine's POAM-105.

## What it does

- Adding a project installs it so that its engine reads its source and looks for changed files, every
  5 seconds unless the Serving settings say otherwise. 0 installs it without reading the source.
- The review a person accepts says which: "Reads this project's source files, on this computer only,
  and looks for changed files every 5 seconds", or that it does not.
- A project that is already installed keeps the choice it was installed with.

| Subject | File |
|---|---|
| the choice, into the plan | `src-tauri/src/rrd/engram.rs` (`follow_seconds`) |
| the setting | `src/shell/config/model/settings.ts`, `src/shell/settings/tabs/Serving.tsx` |
| the review | `src/shell/projects/installation/` |

## Evidence

- `src-tauri/src/rrd/client/process/followed.rs`, with a real engine: a project added through the
  desktop's own install is searchable by a function's name, and by another after the file is edited,
  with nothing stepping the engine.
- `tests/smoke/projects.spec.ts`: the review's sentence, and both requests carry the choice.

## Not done

- Nothing in Connectome shows how far the reading is, or that it stopped.
- The engine builds no embeddings, text index or vectors from what it reads.
- A project installed before this cannot be switched over from Connectome.
