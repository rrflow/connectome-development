# Deleting a project's data, and scratch projects

**Status:** built; the engine is pinned at `8596f134`
**Date:** 2026-12-17

## Why

Owner, 2026-12-16: "resume getting rrflow natively supporting all the remaining code in
connectome". The upstream client could delete a database after its name was typed, and had a sandbox
to try something in. Connectome could only take a project off its list. The engine can now delete a
project's data, so these are the screens for it: packages P1 and P2 of the engine's conversion plan.
P2, a throwaway project, needed no more of the engine than P1.

## What it does

**Delete its data**, on a stopped project's row:

- The window shows the engine's plan before anything happens: what goes, with files and bytes, and
  what stays, with the reason. Its backups stay unless the box is ticked.
- The button works once the whole name, `namespace::project`, is typed.
- Deleting takes the project off every list and leaves the person's own files. If the engine refuses,
  nothing is forgotten here and the window reads a new plan.

**Open a scratch project**, on the overview, in the projects window and in the command palette, gives
an empty project with no folder to choose and nothing to review:

- **Start over** empties it under the same name; its query tabs stay.
- **Discard**, or closing Connectome, deletes it. What a crash left is deleted at the next start.
- It is a real project in a folder of Connectome's own, deleted by the engine like any other. One that
  another Connectome is running is refused by the engine and left alone.

| Subject | File |
|---|---|
| the deletion window | `src/shell/projects/DeleteProject.tsx` |
| what a project's row can be asked to do, out of the window's file | `src/shell/projects/useRowActions.ts` |
| the plan and the deletion, natively | `src-tauri/src/rrd/engram/deletion.rs` |
| scratch projects | `src-tauri/src/rrd/engram/scratch.rs`, `src/rrflow/projects/scratch.ts` |
| running an engine command, which had three copies | `src-tauri/src/rrd/engram/command.rs` |

## Defects fixed

- The header went on saying "RRD connected" after the open project was stopped.
- When Connectome closed a project's session to stop it, the open view signed in again at once, to the
  engine that was about to go. It now waits until an engine greets it anew.
- "Open project" forgot that a project was to run in an engine of its own.

## Evidence

- `tests/smoke/projects.spec.ts`: three tests. The header's part fails on the old code.
- `src-tauri/src/rrd/client/process/deletion.rs` and `scratch.rs`, with a real engine: refused while
  running and under half a name; the neighbour in the same engine still answers; a scratch project is
  ended by its own process or the next, never while it runs, and nothing outside its folder is touched.
- The desktop window with a real engine: a project added, stopped and deleted, with only the person's
  file and the empty installation lease left; a scratch project opened, emptied, left by a killed
  process and gone after the next start, opened again and gone after the window was closed.

## Not done

- A backup that was kept cannot be restored into a new project. The engine has no command for it
  (POAM-098), and the window says so.
- Scratch projects in a browser or a container: the engine cannot run in one yet.
- No test holds the waiting session or "Open project" with an engine of its own; the first was seen
  working in the desktop window, the second was read only.
- Tried on Windows only.
