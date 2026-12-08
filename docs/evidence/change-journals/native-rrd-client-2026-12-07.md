# Remove the inherited vendor client from Connectome

**Status:** change journal, 2026-12-07, branch `claude/native-rrflow-client-20261207`
from `main` at `f5c45e58`. Owner direction, 2026-12-07: author the inherited vendor client's
uses as RRFlow code and take that client out of Connectome.

## Current and target behavior

Before: `src/vendor/rrflow-client.ts` re-exported the inherited vendor's JavaScript client as
`RRFlow`, and 39 files imported it. Seven inherited views (GraphQL, designer,
authentication, functions, parameters, documentation, 3.0 migration) ran the vendor's query language
through it at `/c/$connection/$view`, with an in-browser `mem`/`indxdb` sandbox and a
`/mini` embed. A connection held the vendor's sign-in fields (root, namespace,
database, record access, username, password). Four packages carried it: the vendor's
client, its WebAssembly engine, and its query-language WebAssembly parser (v2 and
v3); `graphql` and `cm6-graphql` served the GraphQL view.

After: none of that exists. The Query view and the Explorer already ran natively over
RRD through `src/rrflow/session.ts` and the Tauri client in `src-tauri/src/rrd`; they are
unchanged. A connection holds an RRD address (`http` or `https`) and a control-plane
bearer token. Signing in is RRD's own: the operator credential file the native process
reads (`src/features/runtime/session/session.tsx`). The connection address probe calls
RRD's public `GET /v1/health/live`.

## Mapping: what each inherited use served, and where it goes

| Inherited use | RRD operation that serves it | State |
| --- | --- | --- |
| Query console (vendor `query`) | `query-execute` `POST /v1/query` | Native already (Query view) |
| Table browse / explorer | `query-execute`, `data-schema-read` | Native already (Explorer) |
| Designer / table definitions | `data-schema-read` `POST /v1/data/schema`, schema write in `query-transaction-execute` | Owed: no native designer view yet |
| Data export / import | `query-export` `POST /v1/query/export`, `query-transaction-execute` | Export native in the runtime views; import owed |
| Authentication view (users, access) | none | Engine gap: RRD has API-key principals and session bearers only |
| Functions, parameters | none | Engine gap |
| GraphQL | none | Not an RRFlow surface |
| 3.0 migration, sandbox, mini embed | none | Vendor-only; removed |

Capabilities still owed stay in `docs/inherited-capability-parity.json`; this change
does not mark any of them native.

## Changed paths

- Removed: `src/vendor/`, `src/connection/`, `src/routes/c/`, `src/routes/mini/`, the
  seven inherited features, `src/providers/Designer/`, `src/shared/util/rrflowql/`,
  the sandbox, mini embed, namespace/database pickers, schema/dataset hooks, the
  inherited modals, `src/components/ConnectionDetails/authentication.tsx`, the
  GraphQL editor pieces, `patches/graphql@16.10.0.patch`, `tools/mini-embed.html`.
- Edited: `package.json`, `pnpm-lock.yaml`, `vite.config.ts` (no wasm, no mini entry),
  `src/shared/types.tsx` (`Authentication` is `{ protocol, hostname, token }`,
  `Protocol` is `http | https`), `src/shared/util/config/migrator.tsx` (narrows saved
  connections), `src/stores/database.tsx` (native state only), routing, commands,
  sidebar, toolbar, feature flags, constants, license report, file-size baseline,
  `docs/native-client-requirement.json` (0 inherited dependencies, 0 importers).

## Commands and results

- `node_modules/.bin/tsc --noEmit`: 0 errors (baseline before the change: 0).
- `pnpm run check` (all 42 steps run one by one with `node_modules/.bin` on `PATH`):
  42 passed. `biome check .`: 0 errors, 6 warnings, all in files this change does not
  touch.
- `vite build`: passed. `dist/` has no `.wasm` file and no string naming the vendor.
- `pnpm install`: removed the six packages named above; `pnpm-lock.yaml` has no
  match for the vendor's name or `graphql`.
- Live RRD (engine `rrflow-development` `main` `a724c89`, debug build): a standard
  library script installed a fresh project, served it on loopback and sent the same
  RRD envelopes the native client sends. Health-live 200; session-create with a wrong
  credential 401 `unauthenticated`; with the operator credential 200, principal
  `local-operator`; `data-schema-read` 200; an rrflowQL transaction
  (`BEGIN; MUTATE $schema; MUTATE $first; MUTATE $second; MUTATE $edge; COMMIT;`)
  committed at cursor 6; five rrflowQL reads returned 2, 1, 1, 0 (valid time 50,
  before the records' valid_from 100) and 2 rows; `SELECT * FROM nowhere` refused
  with a parse error; session-close 200; a query on the closed session 412.

## Not run, and why

- `cargo` checks and the live-RRD tests in `src-tauri/src/rrd/client/process.rs`
  (`--ignored`): this machine has no `webkit2gtk-4.1`, `gtk+-3.0` or `libsoup-3.0`,
  and installing them needs the owner's yes. No Rust file changed.
- `pnpm test:smoke` (Playwright): no browser is installed here, for the same reason.
  The smoke specs reference none of the removed views.
- Node is v22 here; `package.json` asks for 24.22 or later.

## Remaining gaps (not faked)

- RRD has no record users or password accounts; the owner's 2026-12-07 direction says
  RRFlow has logins and passwords. The sign-in Connectome can offer today is RRD's
  API-key principal (operator credential file) plus session bearer.
- No native designer, functions, parameters or import views yet; see the mapping.
- The browser build has no RRD path by design: credentials stay in the native process.
