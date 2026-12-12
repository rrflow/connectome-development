# The Access view changes roles and what a principal holds

**Status:** active landing evidence
**Owner:** the native RRFlow client work; package A2 (first part) of the engine's conversion engine-packages plan (engine pull request 609)

## Change brief

**Baseline:** `main` at `4ea7f591`.

**Why:** the owner, 2026-12-12, asked that the conversion of the inherited client's code to native RRFlow continue (the words are in the engine's owner direction record). Engine pull request 609 added `access-preview` and `access-apply`.

**Current behaviour:** System > Access is read only and says so.

**Target:**
- The engine pin moves to `fe22cb8e`.
- Choosing a principal offers its roles and whether it may sign in. Adding a role (a name, the actions it allows on the whole instance, the roles it inherits) and removing one nobody holds or inherits sit under the roles table.
- Every change is asked of the engine as a preview first. Its answer is shown in a sentence, and only then can it be applied. A refusal is shown in the engine's words and nothing is stored.
- The actions a role may be given and the instance it is given on are copied from the engine's own grants; nothing is hard-coded in Connectome.

**Placement:** the `access` feature: `services/changes.ts` (pure rules), `services/access.ts` (the calls), `components/AccessChangeBar.tsx`, `AccessPrincipalChange.tsx`, `AccessRoles.tsx`; the native commands in `src-tauri/src/rrd/client/access.rs`.

**Stop condition:** a control needs something the engine cannot do. Met for adding or removing a principal and for keys: those controls are not shown.

## Verified for the record

*Changed:* the pin (`src-tauri/Cargo.toml`, `Cargo.lock`, `package.json`, `pnpm-lock.yaml`); `src-tauri/src/rrd/client/access.rs`, `src-tauri/src/rrd.rs` (`rrd_access_preview`, `rrd_access_apply`), `src-tauri/src/main.rs`, `src-tauri/src/rrd/client/process/access.rs`; the feature files above and `components/AccessView.tsx`; `src/rrflow/views.ts`; `scripts/test-access.mjs`; `tests/smoke/access.spec.ts`, `tests/smoke/support/diagnostic.ts`; the three engine fixtures, regenerated with `CONNECTOME_WRITE_GOLDEN=1` (the offer gains two operations; the others change only the engine revision).

*Live proof:* `RRFLOW_BIN=<engine fe22cb8e> cargo test process::access -- --ignored` passed (2 passed): on a freshly installed and served engram a role is previewed (nothing stored, the read is unchanged), applied (the read equals the preview), refused from the old revision with the engine's "read it again before changing it", and removed again.

*Other checks:* `scripts/test-access.mjs` 11 tests; `tests/smoke/access.spec.ts` 4 tests (the list; a principal's roles and sign-in changed by preview then apply, with the two requests captured equal; the engine's refusal shown and nothing stored; a role added, and a held one not removable). A screenshot of the screen with a previewed change was read: dark teal and burnt orange, as the rest.

*Ledger:* "Edit system user" and "Remove system user" move from "engine cannot do it" to partial. Counts: 186 native, 61 partial, 69 the engine cannot do, of 351.

## Checks not run

- Two live tests that need CI's stamped engine binary and staged sidecar, as before.
- No desktop capture and no visual baseline for the changed screen.

## Not built

Adding or removing a principal, replacing a key, validity windows, descriptions, token issuers and bound identities: each waits for an engine operation (engine POAM-103).
