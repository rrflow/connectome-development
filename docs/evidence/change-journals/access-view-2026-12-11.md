# The Access view: who may sign in to the project's engine and what each may do

**Status:** active landing evidence
**Owner:** the native RRFlow client work; package A1 of the engine's conversion engine-packages plan (engine pull requests 601 and 603)

## Change brief

**Baseline:** `main` at `d6a94d58` (pull request 163, the Functions view).

**Why:** the owner, 2026-12-11: the engine work the conversion waits on is planned by subject and executed; and "we need to be working at all times off the latest". Engine pull request 603 added the public `access-read` operation. Four rows of the ledger's authentication area needed only that read.

**Current behaviour:** Connectome pins the engine at `0e4a9b52a`, which has no access operation. No screen shows a principal, a role or a sign-in method. The inherited Authentication view was removed with the inherited client.

**Target:**
- The engine pin moves to `1cedc1bce`, engine `main` with `access-read`.
- System > Access lists every principal (kind, whether it can sign in, roles, own grants, valid until) with a count and a search; choosing one shows everything it may do, its own grants and each role's, inherited roles included, and what a grant is narrowed to. It lists roles with what they inherit and how many principals hold them, token issuers and bound identities.
- Read only. The engine has no public operation that changes access; the screen says so.
- The types are the pinned SDK's own (`SuccessPayload<"access-read">`), not copied by hand.

**Placement:** the framework's `access` feature (engine pull request 602): `src/features/access/` with `components/` and `services/`; the native command in `src-tauri/src/rrd/client/access.rs`; the route file `src/routes/runtime/$id/system/access.tsx`. Nothing is added under `src/features/runtime/`.

**Stop condition:** the screen needs anything the engine does not return. Not met.

## Verified for the record

*Changed:*
- `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, `package.json`, `pnpm-lock.yaml`: the engine at `1cedc1bce`.
- `src-tauri/src/rrd/client/access.rs`, `src-tauri/src/rrd.rs` (`rrd_access`), `src-tauri/src/main.rs`, `src-tauri/src/rrd/client/process/access.rs`.
- `src/features/access/services/access.ts` (the call), `services/snapshot.ts` (types and pure reading), `components/AccessView.tsx`, `components/AccessGrants.tsx`, `index.ts`; the route file; `src/rrflow/views.ts` (the view needs `access-read`), `scripts/view-registry-at-the-pin.json`.
- `scripts/test-access.mjs`, `tests/smoke/access.spec.ts`, `tests/smoke/support/diagnostic.ts` (the stand-in for `rrd_access`).
- `src/rrflow/fixtures/engine-offer.json`, `engine-queries.json`, `engine-values.json`: regenerated with `CONNECTOME_WRITE_GOLDEN=1` against the engine at `1cedc1bce`. The offer gains `access-read`; the other two change only the engine revision.

*Live proof:* `RRFLOW_BIN=<engine 1cedc1bce> cargo test access_is_read_from_a_live_engine -- --ignored` passed (1 passed, 10.86 s): a freshly installed and served engram enforces access, lists at least one principal, some principal or role is granted `security_read`, the reply holds no `credential_sha256` and no `signing_key_sha256`, and a second read is equal.

*Other checks:* `pnpm check` passed, with `scripts/test-access.mjs` (6 tests) in it. `pnpm build` passed. `pnpm exec playwright test tests/smoke/access.spec.ts` passed; its screenshot shows the screen in the dark teal and burnt orange palette. `cargo clippy --locked --all-targets -- -D warnings` and `cargo fmt --check` clean; `cargo test --locked` 104 passed.

*Ledger:* four rows of the authentication area move from "engine cannot do it" to native: the view shell, the list of users, the list of access methods and the read-only view of one. Counts: 186 native, 58 partial, 69 engine cannot do it, of 348; 139 not yet native.

## Seen once, not explained

The full smoke suite ran once with 53 passed and 1 failed: `documentation.spec.ts:111`, "the palette opens the API reference with its examples in a chosen language". Run alone straight after, it passed. It does not touch the Access view. It was not investigated further; candidate CI runs the suite again.

## Checks not run

- Of the 41 live-engine tests, 39 passed locally. Two need what only CI stages: `selected_source_worker_roundtrips_through_installed_ui_adapter` expects an engine binary stamped with the pinned source commit, and `the_bundled_engine_serves_as_the_verified_sidecar` expects the staged sidecar.
- No desktop capture was taken and no visual baseline was added for the new screen.
- macOS and Linux native builds; CI runs them.

## Not built

Adding, changing, disabling and removing a principal, a role, an issuer or a binding; signing in with a name and a password; what this session itself may do. Each waits for an engine operation (engine POAM-103).
