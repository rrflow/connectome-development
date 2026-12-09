# A saved profile is RRD-only: the inherited authentication block is gone

**Status:** active landing evidence
**Owner:** the native RRFlow client work, after pull request 136

## Change brief

**Baseline:** `main` at `55230dea` (pull request 136 merged).

**Why:** the owner, 2026-12-07, asked for the inherited client's code to be authored as RRFlow and taken out of Connectome. After pull request 136 a saved profile still kept the engine address and a control plane's token in the inherited `authentication` block, under the inherited names (`hostname`, `token`), and templates kept them as `values`.

**Current behaviour:** `Connection.authentication` and `Template.values` held `{protocol, hostname, token}`. Four views built the engine URL from them by hand. Configuration version 2.

**Target:**
- `Connection.endpoint` is `{protocol, host}`, and `Connection.controlToken` is a control plane's bearer.
- `Template.endpoint` is the same, with no token.
- One helper, `endpointUrl`, builds the origin.
- Configuration version 3, so an older build shows its Incompatible configuration guard instead of misreading the file.

**Failure oracle:**
- a saved version 2 profile fails to load, or anything reads the inherited block;
- a type check, unit test or smoke step fails.

**Decision:** no conversion. The owner's canon is "Pre-release: no backward compatibility", and current usage never justifies keeping a design. A first version of this pull request converted version 2 profiles once on load; it was taken out before merge, on that canon (relayed 2026-12-08). A profile or template saved before version 3 keeps its name, tabs and history, its address starts empty to be entered again, and the inherited block is dropped unread. A served project's address is written again the next time it is served (`src/components/ActionBar/served-connection.ts`).

**Stop conditions:** none reached.

**Research decision:** none. No upstream source was read.

**Trace and debugging decision:** none.

## Verified for the record

*Changed:*
- `src/shared/types.tsx`: `Authentication` becomes `Endpoint {protocol, host}`; `Connection.endpoint`, `Connection.controlToken`; `Template.endpoint`.
- Every reader converted: the runtime details form, the create and edit pages, the served connection, the overview card, the profile search, the project layout, diagnostics, the control plane and the connections view.
- `src/rrflow/client/runtime-profile.ts`: `endpointUrl`; `splitEndpoint` returns `host`.
- `src/shared/util/config/migrator.tsx` renamed to `migrator.ts` (it has no JSX, and Node's type stripping cannot load `.tsx`). Its connection step converts nothing: it gives a pre-version-3 profile or template an empty `endpoint` and drops `authentication`, `values`, `lastNamespace` and `lastDatabase` unread.
- `src/shared/util/config/defaults.tsx`: `CONFIG_VERSION` 3; `createBaseAuthentication` removed.
- `src/shared/util/config/config.tsx`: a backup without credentials deletes `controlToken`.
- `src/shared/config/schemas.tsx` and `src/adapter/docker.tsx`: `instance.json` reads `endpoint`, `runtimeInstance` and `labels`.
- `src/shared/util/connection/connection.tsx`: the unused `isConnectionValid` and its helper are removed.

*Tests:* `scripts/test-config-migration.mjs` (new, 3 tests): a version 2 profile keeps its name and tabs, gets an empty address and no token, and loses the inherited block; a version 2 template the same; a version 3 file is left unchanged. `scripts/test-templates.mjs` and `scripts/test-runtime-profile.mjs` updated to the new shape.

*Ledger:* four rows move to native: "Connection record shape", "Config migrations and version guard", "Credential handling in config backup and templates" and "Instance-managed connections". Of 348, 162 are native (was 158), 52 partial (was 53) and 21 have engine support with no native UI (was 24); 163 are not yet native (was 167). After main's Documentation view (pull request 138) was merged in: 164 native, 56 partial, 15 with engine support and no native UI, 5 missing, 85 the engine cannot do, 23 not applicable; 161 not yet native.

*Local verification (Linux):*
- `npm run check`: passed (tsc, biome, every check and unit test in the script).
- `vite build`: passed.

## Checks not run

- The render smoke tests (Playwright) were not run locally because the browsers are not installed here; CI runs them.
- The live RRD process tests were not rerun, because no Rust changed.
- No window capture of the converted forms.
