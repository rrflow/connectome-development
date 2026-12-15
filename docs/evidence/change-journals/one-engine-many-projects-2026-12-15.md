# One engine serves the projects, grouped by namespace

**Status:** built and tested against engine `6cd85101`, which stops one project alone
**Date:** 2026-12-15

## Why

Owner, 2026-12-15: "I STILL DO NOT HAVE THIS I BET PROPERLY RUNNING NAMESPACES
PROPERLY MANAGED FOR MY PROJECTS PROPERLY HAVING THE MAIN SYSTEM RUNNING SO I CAN
HAVE DIFFERENT INSTANCES". That was true: Connectome started one engine process for
each project, sent no project name with a request, and showed no namespace.

## What changed

- `src-tauri/src/rrd/engram/host.rs` (new): the first named project starts the
  engine, each next one joins it by `rrflow attach propose` and `approve`, and
  stopping one runs `rrflow stop` for that one. The engine ends with its last
  project. A project with its own engine, or with an endpoint credential mapping,
  gets a process of its own.
- Every native request names its project: sign-in, queries, live subscriptions, the
  public handshake and the liveness check. The name is found from the registry by
  address and instance, so a screen cannot leave it out.
- The Projects dialog groups projects by namespace, says which engines run and what
  each holds, takes a namespace when a project is added, and moves a stopped project
  to another namespace, name or engine. The project switcher inside a project lists
  projects under their namespaces too.
- Two places that told projects apart by address were wrong once they share one: the
  Engines view's "this project" mark, and the automatic sign-in, which ran once per
  address and would not have run for a project started again.

## Evidence

`named_projects_share_one_engine_across_namespaces_and_stop_alone`
(`src-tauri/src/rrd/client/process/many.rs`) drives the real engine: four projects
start at once; `work::site`, `home::site` and `work::api` share one address and
`lab::apart` has its own; a write in one is not seen in its neighbour; one project's
credential does not open another; stopping one leaves the others' sessions working; a
project started again under `archive::site` joins the same engine with its data; a
taken name is refused in the engine's words.

The smoke test "projects are grouped by namespace in one engine, and one can be moved
or run apart" drives the production interface with the native side replaced.

The desktop preview was then driven over its debugging port with three new projects:
one `rrflow.exe` child served `home::notes`, `work::site` and `work::lab` at one
address; `site` was stopped (2 of 3 running), moved to `archive`, started again at the
same address and signed itself in; the process id never changed. Of the 47 live tests
45 passed; the two that failed need what only CI has, a staged sidecar and a binary
stamped with its revision.

## Not done

- The engine has no namespace object. A namespace cannot be empty, listed by the
  engine, dropped, or granted to (engine POAM-098, steps 2 and 4 to 7).
- The browser build sends no project name, so it cannot read a project in an engine
  that serves several.
- A project served by an engine Connectome did not start can be opened, not stopped.
