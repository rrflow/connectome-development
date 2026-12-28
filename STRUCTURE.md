# Where a file goes

**Decided by:** the owner on 2026-12-28, after the research filed in the engine repository as
`docs/research/connectome-scaffolding-and-style-recipes-architecture-research.md`. The engine
repository's framework record, section 1.5, owns these rules; this page is how they read here.

`structure.json` is the declaration. `scripts/check-structure.mjs` enforces it in `pnpm check`.
To change the structure, change the declaration: nothing else names a folder or a rule.

## Connectome mirrors the engine

Connectome is the interface of the Rust engine and nothing else. Each feature folder is one area
of a project, the same areas the routes and the rail use, and each is named for the part of the
engine it shows. Inside an area, one folder for each view.

| `src/features/` | The Rust it shows (engine repository) | Views inside |
|---|---|---|
| `access/` | `rrflow/security` | `principals`, `policies` |
| `activity/` | the audit trail and the change feed in `rrd/engine` | `log`, `stream` |
| `engine/` | `rrflow/lsm`, `rrflow/kv`, `rrflow/cld`, `rrflow/tx` | `components`, `storage` |
| `knowledge/` | `rrflow/db`, `rrflow/vector` | `claims`, `models`, `designer`, `dump`, `import`, `paths`, `records`, `tables`, `vectors` |
| `query/` | `rrflow/ql` | `editor`, `functions`, `parameters` |
| `reasoning/` | prompt flights, tasks and indexing in `rrd/engine` | `flights`, `plan`, `routes`, `runs`, `tasks`, `traces`, `workbench` |
| `system/` | `rrd/server`, `rrd/contract` | `api`, `backups`, `capabilities`, `cluster`, `connections`, `engines`, `instance` |
| `overview/` | a project's home | `home` |
| `workspace/` | not a project: the application's own start pages | `overview`, `create-connection`, `control-plane`, `diagnostics` |

Below the features sits `src/project/`: the open project that every area stands on. Its session,
its frame, the gate that decides whether a view may open, its guides, live changes, graph and
record inspector. Each of those is there because two or more areas use it.

## The four questions

Ask them in order. Each is answered by counting who imports the file, never by taste.

1. **Does a URL show it?** It is a route file in `src/routes/`, named the way the router names
   them. A route file declares; it does not hold the screen's logic.
2. **Is it about one area of a project?** It lives in that area's feature,
   `src/features/<area>/<view>/`. A feature is self-contained: it never imports another feature.
3. **Do two or more features need it together?** It is composed above them, in `src/sections/`
   or in the route. That is what replaces one feature reaching into another.
4. **Is it about no subject at all, and do two or more boundaries already use it?** Only then is
   it cross-cutting code: a component in `src/ui/`, anything else in `src/shared/`. One user is not enough: it stays with that user until
   a second one asks for it.

A boundary is a layer (`shell`, `routes`, ...) or, inside `features`, one feature.

## What may import what

Imports run one way, downward. The order was measured from the code on 2026-12-28, not chosen:
each layer imports only layers below it. `structure.json` holds the exact lists.

| Layer, top to bottom | What it is |
|---|---|
| `app` | the composition root: it starts the application and creates the router |
| `routes` | one file for each URL |
| `sections` | a block of a page that needs two or more features |
| `features` | one folder for each area of a project; a feature never imports another |
| `devkit` | developer panels, composed by routes |
| `project` | the open project every area stands on |
| `shell` | the window's frame, its commands, its notices and its settings screens |
| `navigation` | where the application can go: the menu built from the routes, links, the current place |
| `ui` | the component library: what the interface is built from |
| `editor` | the code editor |
| `platform` | the desktop and browser adapters |
| `rrflow` | the engine's client, its types, and the query language as the engine reads it (`rrflow/ql`) |
| `config` | settings: their schema, their store, and reading one |
| `shared` | cross-cutting code with no subject: pure functions, hooks, assets, the notice channel |

Two things keep the order true where it would otherwise bend. Code below the interface raises a
notice through `shared/notices.ts` and the `ui` layer shows it, so an adapter never imports a
component. And the root route is given the window it is shown in through the router's context,
so no route imports the application.

Whether a feature may import another is one value in the declaration
(`features.importAnotherFeature`). It is `never`. The other value, `through-index`, would allow
it through the other feature's entry file only.

Cross-cutting code is `shared` and `ui`. A file is there only when two or more boundaries use
it, or other cross-cutting code does.

## What a name says

| A file that is | Is named | Example |
|---|---|---|
| a component | `PascalCase.tsx` | `BranchRow.tsx` |
| the one component a route shows | `PascalCase.page.tsx` | `Branches.page.tsx` |
| a section: a block that reads data | `PascalCase.section.tsx` | `BranchList.section.tsx` |
| a component's style recipe | its component's name, `.recipe.ts` | `BranchRow.recipe.ts` |
| a hook | `useThing.ts`, or `useThing.tsx` when it draws something | `useBranches.ts` |
| the data reads for a subject | `kebab-case.queries.ts` | `branches.queries.ts` |
| a schema | `kebab-case.schema.ts` | `branches.schema.ts` |
| a store | `kebab-case.store.ts` | `branches.store.ts` |
| any other module | `kebab-case.ts` | `branch-standing.ts` |
| a feature's entry | `index.ts`, at the feature's root only | `features/branches/index.ts` |

A section reads data: it uses a `.queries.ts` or a `.store.ts`. A component takes what it shows
as its inputs and reads nothing. No other file is called `index`. Route files keep the router's
own names.

## Limits

- At most 12 source files in a folder. A folder past that has stopped grouping anything.
- At most 400 lines in a file (`scripts/check-file-size.mjs`).

## What the gate does

`node scripts/check-structure.mjs` reads the tree and reports each breakage as
`rule | file | what is wrong`.

`structure-baseline.json` is the list of what the tree still breaks. It held 205 entries on
2026-12-28, when the gate was turned on, and it was empty by the end of that day: the features
were regrouped (164 left), the files renamed (70), and the layers put in their measured order
with the last upward imports removed (0). The gate fails on any breakage. Should an entry ever
be recorded again, it fails when the entry no longer holds, until
`node scripts/check-structure.mjs --shrink` takes it off, so the list can only get shorter.

## Not enforced yet

- That a component reads no data and a section does. No file carries `.page` or `.section` yet,
  so the rule has nothing to check; it starts when the files are renamed.
- Style recipes. The name is reserved; how a recipe is declared is not decided here.
- `src/sections/` does not exist yet. It is created with its first section.
