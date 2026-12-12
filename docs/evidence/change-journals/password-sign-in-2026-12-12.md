# Sign in with a name and a password; give a principal a password

**Status:** active landing evidence
**Owner:** the native RRFlow client work; the Connectome half of engine pull request 614 (package A3 of the conversion engine-packages plan)

## Change brief

**Baseline:** `main` at `69f6fbdc`.

**Why:** the owner, 2026-12-07: RRFlow has logins, passwords and accounts like any other engine or platform; and 2026-12-12: an engine operation lands with what uses it. Engine pull request 614 lets a principal sign in with its name and a password.

**Current behaviour:** Connectome signs in only with the credential file the installation wrote. The Access screen manages keys, not passwords.

**The plan, made before any change:**

| Subject | Where it applies | In this package |
|---|---|---|
| Signing in | the native connect (`src-tauri/src/rrd/client.rs` and `client/sign_in.rs`), which also reopens a session before it lapses | yes: a name and password in place of the file; the reopen uses whichever was used |
| Signing in, the screen | the session panel, the one place a session is opened | yes: a name and password form under the credential file |
| Signing in again without typing | reconnect after the engine restarts, while the window lives | yes: the native process holds the password in memory for that |
| Signing in again after the app restarts | the saved connection | no, on purpose: the password is not saved, so it is typed again. Said on the form |
| Setting a password | the Access screen, for a chosen principal | yes: typed twice, previewed by the engine, applied |
| Where the verifier is made | the native process, not the webview | yes: the engine is sent only the verifier |
| Taking a password away | the Access screen | yes |
| Showing who has one | the principals table | yes: "key" or "key or password" |
| Templates, the served-connection shortcut, the command line | they carry a credential path | not changed: they stay key-based |

**Target:** as the "yes" rows, with the engine pinned at `e8466dcb`.

**Placement:** `src/features/runtime/session/PasswordSignIn.tsx` beside the session panel; `src/features/access/components/AccessPrincipalPassword.tsx`; rules in `src/features/access/services/changes.ts`; the native command in `src-tauri/src/rrd/client/access.rs`.

**Stop condition:** the password would be written to the configuration, a log or the query cache. Checked: it is in React state until sent, in the native process's memory after, and nowhere else.

## Verified for the record

*Changed:* the pin (`src-tauri/Cargo.toml`, `Cargo.lock`, `package.json`, `pnpm-lock.yaml`); `src-tauri/src/rrd/client/sign_in.rs` (new: `RrdPasswordSignIn`, `SignIn`), `src-tauri/src/rrd/client.rs` (uses it), `src-tauri/src/rrd/client/access.rs` (`set_password`), `src-tauri/src/rrd.rs` (`rrd_access_set_password`), `src-tauri/src/main.rs`; five test call sites that build a connect request; the two new components, `session.tsx`, `AccessChangeBar.tsx` (a request the native layer builds), `AccessView.tsx`; `services/access.ts`, `services/changes.ts`; `scripts/test-access.mjs`; `tests/smoke/access.spec.ts`, `tests/smoke/support/diagnostic.ts`; `src-tauri/src/rrd/client/process/access.rs`; the three engine fixtures (only the engine revision changes).

*Live proof:* `RRFLOW_BIN=<engine e8466dcb> cargo test process::access -- --ignored` passed (5 passed). The new one, on a freshly installed and served engram: the operator adds a principal; a password preview stores nothing; the apply leaves `has_password` true and no read contains the password; the native connect with that name and a wrong password is refused; with the right one it opens a session whose own permissions name that principal and its two grants.

*Other checks:* `scripts/test-access.mjs` 15 tests (the new one: a password is 12 to 1024 bytes, counted in bytes, and typed the same twice). `tests/smoke/access.spec.ts` 10 tests, the two new ones being a password set after a too-short one and a mismatch are refused, with the two native calls captured as a preview then an apply, and taken away again; and a person signing in by name, a wrong password showing the engine's refusal.

*Ledger:* "Username/password sign-in" is native. "Sign-in composition" and "Token / password sign-in" move from "engine cannot do it" to partial. "Create system user" and "Edit system user" stay partial with smaller gaps. Counts after this change are in the rendered ledger.

## Regression evidence

The whole suites were run before the push. The first run of `pnpm check` failed in the file-size gate: the native client file and `src/rrflow/session.ts` are over their limit and may only shrink, and each had grown. The sign-in code moved into `src-tauri/src/rrd/client/sign_in.rs` and the request type into the session feature; both files are now shorter than before (1,372 and 1,494 lines).

After that: `pnpm check` exit 0; `pnpm build` passed; every smoke test passed on the second whole run (63 of 63; the first is described below); `cargo clippy --locked --all-targets -- -D warnings` and `cargo fmt --check` clean; `cargo test --locked` passed. Counts are in the pull request.

## Seen once, not explained

The first whole smoke run after the file-size repair had 62 passed and 1 failed: `documentation.spec.ts:79`, "the guide and the reference follow one language, and another table asks again". Its message was not kept. Run alone the four documentation tests passed, and the next whole run passed 63 of 63. This package does not touch the Documentation view. A different test in the same file (`:111`) failed once in the same way on 2026-12-11, so the Documentation smoke tests fail now and then when the whole suite runs; the cause is not known and nothing here changes it.

## Checks not run

Two live tests that need CI's stamped engine binary and staged sidecar, as before. No desktop capture.

## Not built

Signing in with a pasted token; a person changing their own password; a password kept across an app restart.
