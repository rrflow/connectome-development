# A Developer area: features switched in the engine, and the project's Git branches

**Status:** built; the engine is pinned at `748fcff4`
**Date:** 2026-12-27

## Why

Owner, 2026-12-27: "we need the dev UI/staff/feature flags for our UI so we can have measurements,
and truly get this moving where I can start to truly have this load rrflow-development and have it
see its branches and have it tailored for development. Fully UI friendly for non technical and
technical via connectome". The engine gained the three operations this needs the same day (engine
pull request 691). Connectome's own flags are a local file anyone can change by name; they gate
nothing in the engine.

## What it does

1. **Pin.** `package.json`, `src-tauri/Cargo.toml`, both lock files and the three engine fixtures
   move from `3c123948` to `748fcff4`. The fixtures were rewritten by the live tests against a
   build of that revision (`CONNECTOME_WRITE_GOLDEN=1`).
2. **A Developer area** on the project's rail (`src/routes/runtime/$id/developer/`), with two
   views. Their parts are in `src/devkit/`, the folder the framework names for developer panels.
3. **Features.** Every developer feature the engine holds a switch for: its stage, whether it is
   on, who changed it and when, and how many times it was used and refused since the engine
   started. The switch is the engine's, so a change here is a change for everyone who uses that
   engine. A sign-in without the permission to change sees the table and is told it may not change.
4. **Branches.** What the checkout is on, each local branch with its commit and whether it is at
   the same commit as the remote branch it follows, the remote branches, and other checkouts the
   repository records. While the feature is off the view says so and where to turn it on.
5. **Who may open it** is the engine's answer, not Connectome's: both views are in `VIEW_NEEDS`,
   so the view gate holds back a sign-in whose grants lack what the engine's catalogue names for
   those operations.

*Changed:* the pin; `src-tauri/src/rrd/client/developer.rs`, `rrd.rs`, `main.rs`;
`src/devkit/{developer.ts,words.ts,FeatureSwitches.tsx,ProjectBranches.tsx}`; the three route
files; `src/rrflow/views.ts`; one icon; `scripts/view-registry-at-the-pin.json`.

## Evidence

| What | Result |
|---|---|
| `process::developer` (ignored live test, real engine at the pin, the product's serve path) | off at baseline; the branch read refused with "is off"; turned on, with who recorded; the branches of a repository in the project folder read back; one use and one refusal counted |
| `scripts/test-developer.mjs` | 4 passed: the words for a feature, a branch's standing, the checkout |
| `scripts/test-permissions.mjs` | 10 passed; the new case holds both views back without `developer_feature_use` and names `developer_feature_admin` as what a look-only sign-in lacks |
| `tests/smoke/developer.spec.ts` | the off notice; the switch; the branches with their standing |
| `pnpm check` | pass |
| `pnpm build`, whole browser suite | 107 passed |
| `cargo test` (117 passed, 52 ignored), `cargo clippy --all-targets -D warnings` | pass |
| the three golden writers with `CONNECTOME_WRITE_GOLDEN=1`, 4 tests | pass |

## Not done

- The area is on the rail for every sign-in. The view gate refuses one without the permission;
  the rail does not hide what it cannot open.
- Not opened in the desktop app against the owner's installed projects. Those were installed
  before the two permissions existed, so the engine will refuse them there until they are granted.
- Connectome's three local flags are unchanged and still local.
- No measurements beyond the two counts; no plugins.
- The whole ignored live suite was not run, only the golden writers and the new test.
