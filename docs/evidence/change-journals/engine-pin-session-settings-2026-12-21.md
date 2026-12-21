# The engine pin moves to the session and upgrade work; the session setting is a choice

**Status:** built; the engine is pinned at `3c123948`
**Date:** 2026-12-21

## Why

The engine gained two things on 2026-12-20: it records an AI client's session under two operator
settings (engine pull request 635), and it carries an installed project to a later executable
(636). Owner, 2026-12-20: "Shouldnt we offer UI that gives the operator the capability to make the
decision". The settings existed only in the engine; Connectome was pinned before them.

## What it does

1. **Pin.** `package.json`, `src-tauri/Cargo.toml`, both lock files and the three engine fixtures
   move from `dd811a34` to `3c123948`. The fixtures were rewritten by the live tests against a
   build of that revision (`CONNECTOME_WRITE_GOLDEN=1`); the only content change is the new
   operation `host-event-submit` in the offer.
2. **The two settings are in Access > Policies and preferences**, because that table lists every
   setting the engine has (`src/rrflow/configuration.ts`): what is kept from AI client sessions, and
   how much context is given back per prompt.
3. **What is kept is a named choice**, not a number: nothing; that a session and its events
   happened; prompts and replies too. The engine stores 0, 1 and 2 and owns what each does. The
   same names show in the table of values the next request will use.

## Evidence

| What | Result |
|---|---|
| `tests/smoke/policies.spec.ts` | the installed value shows by name; choosing "Prompts and replies too" previews a change carrying preference 2 |
| `pnpm check`, `pnpm build`, browser suite, Rust tests and lint, real-engine suite | see the pull request |

## Not done

- No Sessions view: recorded sessions are reachable only through the Query view.
- `rrflow upgrade` is not offered here. A project installed by an earlier engine build is still
  refused by this one until it is upgraded from the command line.
- The first whole browser run on this machine had two failures (`code-editor.spec.ts:18`,
  `highlight-tool.spec.ts:4`) while another build was compiling; both passed alone and in the two
  whole runs after. Their messages were not kept.
