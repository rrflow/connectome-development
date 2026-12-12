# Views say what the sign-in may not do; the query editor reads a negative number

**Status:** active landing evidence
**Owner:** the native RRFlow client work; the Connectome half of engine pull requests 611 (`session-permissions-read`), 612 and 613 (whole-number literals)

## Change brief

**Baseline:** `main` at `3f24cbb1`.

**Why:** the owner, 2026-12-12: an engine operation is "properly implemented initiatlly", with what uses it, "based off proper planning zero regression". Two engine changes had landed with nothing in Connectome using them. This package is their use, in one piece.

**Current behaviour:**
- A view finds out that the signed-in principal may not do something by calling the engine and showing its refusal. System > Access shows its change controls to a principal that may only read.
- The query editor paints `-5` as a word. The engine at the previous pin refused it.

**The plan, made before any change:**

| Subject | Where it applies | In this package |
|---|---|---|
| A view the session may not read | every project view, through the one gate that wraps them (`view-gate.tsx`) | yes: the gate reads the session's permissions and the permission each operation needs, and says which permission is missing |
| A view the session may read but not change | views that list change operations in `VIEW_NEEDS` | yes for the two that list them (Access, Functions); the notice names the permission |
| Change controls shown to someone who cannot use them | Access (this session wrote it) | yes: hidden |
| Other views' change controls | records, schema, backups, knowledge trees, vectors, flights, policies | no: those views do not list their change operations yet. Recorded in the ledger row's gap |
| Views with no `VIEW_NEEDS` entry | several | no: not judged, as before |
| Negative numbers: scanner | `src/editor/rrflowql/engine/scan.ts` | yes |
| Negative numbers: the engine query corpus | `src-tauri/src/rrd/client/process/language.rs`, `src/rrflow/fixtures/engine-queries.json` | yes: one query, accepted by the pinned engine |
| Negative numbers: the value model for parameters | `src/rrflow/model.ts` | not changed: a parameter is typed by its picker, not scanned |

**Target:** as the "yes" rows.

**Placement:** rules in `src/rrflow/views.ts`, beside the view registry they judge (a file of their own made `src/rrflow` thirteen files, one more than the architecture gate allows a folder); the hook in `src/features/runtime/project/session-access.ts`; the native command in `src-tauri/src/rrd/client/access.rs`.

**Stop condition:** the screen would hide something the engine allows. Guarded: unknown permissions, an operation the catalogue names no permission for, and an engine that does not enforce access all admit everything.

## Verified for the record

*Changed:* the pin to `da698622` (`src-tauri/Cargo.toml`, `Cargo.lock`, `package.json`, `pnpm-lock.yaml`); `src-tauri/src/rrd/client/access.rs`, `src-tauri/src/rrd.rs` (`rrd_session_permissions`), `src-tauri/src/main.rs`, `src-tauri/src/rrd/client/process/access.rs`, `process/language.rs`; `src/rrflow/views.ts`; `src/features/runtime/project/session-access.ts` (new), `view-gate.tsx`; `src/features/access/components/AccessView.tsx`, `AccessRoles.tsx`; the Access route file; `src/editor/rrflowql/engine/scan.ts`; `scripts/test-permissions.mjs` (new), `scripts/check-rrflowql.mjs`, `scripts/check-view-registry.mjs`, `scripts/view-registry-at-the-pin.json`; `tests/smoke/access.spec.ts`, `tests/smoke/support/diagnostic.ts`; the three engine fixtures.

*Live proof:* `RRFLOW_BIN=<engine da698622> cargo test process::access -- --ignored` passed (4 passed). The new one: the session's permissions are enforced, at the access's revision, name the session's own principal, equal the grants the engine lists for it, and include the two permissions the Access view needs. The engine query corpus test accepted `WHERE status != -7 AND status != 0`.

*Other checks:* `scripts/test-permissions.mjs` 9 tests (a view not permitted names the permission; a readable view names what it may not change; nothing is held back before permissions are read, when access is not enforced, or for an operation with no named permission; an unserved operation is reported first). `scripts/check-rrflowql.mjs` 175 checks, with `-5` and `-0` read as numbers and a lone minus still a word. `tests/smoke/access.spec.ts` 8 tests, the two new ones signing in with only some permissions.

*Ledger:* "Authority level gating of UI" moves from "engine cannot do it" to partial; its gap lists what is not judged. Counts: 187 native, 62 partial, 67 the engine cannot do, of 351.

## Regression evidence

The whole suites were run before the push, and the first run was not clean:

- **Three smoke tests failed** of 61. Cause: the first version of the hook asked the engine for its operation catalogue on every view, before any sign-in. `connectome.spec.ts:661` guards that creating a profile asks for nothing but the handshake's three reads, and caught it. The hook now asks only for a view that `VIEW_NEEDS` lists and only when the window holds a session.
- **`pnpm check` failed** in the architecture gate: a file of its own for the rules made `src/rrflow` thirteen source files. The rules moved into `src/rrflow/views.ts`.

After both: `pnpm check` exit 0; `pnpm build` passed; `pnpm exec playwright test` 61 of 61, run twice; `cargo clippy --locked --all-targets -- -D warnings` and `cargo fmt --check` clean; `cargo test --locked` 104 passed.

## Checks not run

Two live tests that need CI's stamped engine binary and staged sidecar, as before. No desktop capture.
