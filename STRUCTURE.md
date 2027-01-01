# Where a file goes

**Decided by:** the owner on 2026-12-28, after the research filed in the engine repository as
`docs/research/connectome-scaffolding-and-style-recipes-architecture-research.md`, and extended
on 2026-12-29 with what is inside a view. The engine repository's framework record, section 1.5,
owns these rules; this page is how they read here.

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

## Inside a view

Every view has the same inside (`views` in the declaration):

```
src/features/<area>/
  area.json                 the area's declaration: its place on the rail
  <view>/
    view.json               the view's declaration
    ui/                     what renders
      <View>.page.tsx       the entry: takes no props
      <Part>.section.tsx    a part that reads data through the view's model
      <Part>.tsx            a part that only renders what it is given
      <Part>.recipe.ts      the style recipe of the component it is named for
    model/                  state and pure logic; reads the project context
      use<View>.ts
    api/                    this view's calls to the engine
      <view>.queries.ts
```

Inside a view, imports run `ui/` to `model/` to `api/`, never back:

| Folder | May import | Never |
|---|---|---|
| `ui/` | the layers `ui`, `editor` and `shared`; its own `model/` | `rrflow`, for a type either; its own `api/` |
| `model/` | `project` (the connection, the session key, session gating), `navigation` (the address), the other layers a feature may use; its own `api/` | `rrflow`; its own `ui/` |
| `api/` | `rrflow`, the engine client layer; `config`, `shared` | anything else of the view |

- The route of a view is generated from its `view.json`. It imports the page and nothing else
  from the view. No route file is written by hand.
- A page takes no props. A value a page needs from the address (which tab, which table, which
  layer of the engine when one page is shown at several addresses) is read in `model/`, by name,
  from the string-keyed form `navigation/useLocation.ts` gives, and is declared under `params` in
  `view.json`. A feature may not import `routes`, so a page never reads a route's typed search.
- `model/` names the shapes `ui/` renders, so that `ui/` needs nothing from `rrflow`.
- `ui/`, `model/` and `api/` hold files and no folders: a file sits at most four folders below
  `src/`. A view that outgrows a folder (more than 12 source files) is split into two views.
- `components`, `hooks`, `services` and `state` are not folder names. A view has no `index` file.

**A view's `ui/` is not the `ui` layer.** The gate tells them apart by position alone. A file's
layer is its first folder below `src/`, so `src/features/query/editor/ui/Editor.page.tsx` is in
the layer `features` and the boundary `features/query`. An import is judged by the path it
resolves to: `~/ui/layout/ViewPage` is the layer `ui`; `./Results` and `../model/useEditor` stay
inside the view.

## The declarations

Navigation is generated from one `view.json` for each view and one `area.json` for each area.
Nothing about a view's tab, tooltip, title, address, needs or aliases is typed anywhere else.
The fields are `views.viewFields` and `views.areaFields` in the declaration; a field that is not
listed there is refused.

| `view.json` | | What it is |
|---|---|---|
| `id` | required | `<area>.<view>`, the folder's own path |
| `title` | required | the tab's label and the window's title |
| `explanation` | required | one plain sentence, shown at the pointer |
| `icon` | required | an icon's name in `shared/assets` |
| `order` | required | position in its area, lowest first |
| `needs` | required | `operations` the view calls to show itself, `changes` it calls only to change something, `capabilities` it depends on |
| `shown_by_default` | required | the default of the operator's setting, which the engine stores |
| `opens` | required | `tab`, `window` or `overlay` |
| `leads_to` | required | the ids of the views this one offers as avenues; may be empty |
| `count` | | the live count beside the tab, named by its source |
| `tabs` | | the view's inner tabs, each with `id`, `title`, `explanation` |
| `params` | | every value the page reads from the address: its name, whether it is `in` the `path` or the `search`, and its allowed `values` when they are known |
| `aliases` | | other addresses and link names that open the view |
| `moved_from` | | addresses the view had before |
| `section` | | the folder in `sections/` the route shows in place of the page |

The open inner tab is the search parameter `tab` (`views.tabSearchParam`), as in
`?tab=design`. No view declares a parameter of that name for anything else.

| `area.json` | | What it is |
|---|---|---|
| `id` | required | the area's folder name |
| `title` | required | the name on the rail |
| `explanation` | required | one plain sentence, shown at the pointer |
| `icon` | required | an icon's name in `shared/assets` |
| `order` | required | position on the rail, lowest first |

## Where a view leads

Every view shows one way back, then the avenues of its own boundary, and nothing else.

- **The way back is generated**, never typed: the view's area, and the view the reader came
  from when the window knows it.
- **The avenues are `leads_to`.** A `leads_to` that names no view fails.
- **Three or more pointers to one view are reported**, so that the redundant ones can be removed.
- **No view is an orphan.** A view that no area's tabs and no `leads_to` reach fails.

`scripts/check-navigation.mjs` will enforce this in `pnpm check` (`navigation` in the
declaration). It is written with the generator and does not exist yet.

## The four questions

Ask them in order. Each is answered by counting who imports the file, never by taste.

1. **Does a URL show it?** It is a route file in `src/routes/`, named the way the router names
   them and generated from a view's declaration. A route file declares; it holds no logic.
2. **Is it about one area of a project?** It lives in a view of that area's feature,
   `src/features/<area>/<view>/`, in the folder that says what it does: `ui/`, `model/` or `api/`.
   A feature is self-contained: it never imports another feature.
3. **Do two or more features need it together?** It is composed above them, in `src/sections/`.
   That is what replaces one feature reaching into another.
4. **Is it about no subject at all, and do two or more boundaries already use it?** Only then is
   it cross-cutting code: a component in `src/ui/`, anything else in `src/shared/`. One user is not enough: it stays with that user until
   a second one asks for it.

A boundary is a layer (`shell`, `routes`, ...) or, inside `features`, one feature.

`src/sections/` holds one folder for each composition of two or more areas:
`src/sections/<name>/<Name>.section.tsx` and what only it needs. It imports features and the
layers below them; only a route imports it. The view whose address shows it names it under
`section` in its `view.json`. The folder is created by the pull request that adds the first such
composition, and not before.

## What may import what

Imports run one way, downward. The order was measured from the code on 2026-12-28, not chosen:
each layer imports only layers below it. `structure.json` holds the exact lists.

| Layer, top to bottom | What it is |
|---|---|
| `app` | the composition root: it starts the application and creates the router; it does not import `sections` |
| `routes` | one file for each URL |
| `sections` | a block of a page that needs two or more features |
| `features` | one folder for each area of a project; a feature never imports another |
| `devkit` | panels for developing Connectome itself, composed by routes |
| `project` | the open project every area stands on |
| `shell` | the window's frame, its commands, its notices and its settings screens |
| `navigation` | where the application can go: the menu built from the routes, links, the current place |
| `ui` | the component library: one primitive for each kind of element |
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

### What the `ui` layer holds

One primitive for each kind of element: a view's page frame, figures, a table of records, the
detail of one thing, an explanation at the pointer, a notice, a form field, a status, inner tabs,
two panes, the steps of a trace, preview then apply, work in progress. A view composes them and
lays out nothing of its own. The layer holds nothing about one subject.

Four folders in it were read on 2026-12-29 against that rule. None of them goes into a feature:
`project` uses three of them and may not import a feature, and the fourth is used by two areas.

| Folder | Used by | Where it belongs |
|---|---|---|
| `ui/graph` | `knowledge`, `query`, `reasoning`, `project` | stays in `ui`: it draws a graph it is given |
| `ui/inspector` | `knowledge`, `query`, `project`, `ui` | stays in `ui`: the inspector panel and its open state; the layer itself uses it |
| `ui/change` | `knowledge`, `project` | `project/change`: it calls the engine's session to preview and apply a change |
| `ui/writes` | `knowledge`, `query` | `project/writes`: it runs write functions on the engine's session |

What stays in `ui` of the last two is the primitive that shows a preview it is given.

The trace of a request is product code, in every build: the view that shows it is `query/editor`
and the primitive that lists its steps is in `ui`. `devkit` holds only panels for developing
Connectome itself.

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

A section reads data through its view's `model/`. A component takes what it shows as its inputs
and reads nothing. A page takes no props. No other file is called `index`, and no other feature
may import a feature's entry while the declaration says `never`. Route files keep the router's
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

A rule is turned on with a baseline, never with an exemption. The day a rule starts, what the
tree breaks that day is written to the list once; after that the list only shrinks. No folder is
made exempt so that a rule passes.

## Not enforced yet

- **Inside a view** (`views.enforced` is `false`). On 2026-12-29 no view has a `view.json`, no
  area an `area.json`, and eight view folders are named `components`, `hooks`, `services` or
  `state`. The gate starts checking the view folder, its three import rules, its declarations'
  fields and that a section is imported by routes only in the pull request that moves the first
  view, `query/editor`, into the pattern. That day every view not yet in the pattern goes on the
  list; each leaves it in the pull request that moves it. The binding condition that package
  implements: the gate fails when any `view.json` exists under `src/features/` while
  `views.enforced` is `false`, so no view enters the pattern unchecked.
- **Where a view leads** (`navigation.enforced` is `false`): `scripts/check-navigation.mjs`,
  written with the generator.
- **`ui/change` and `ui/writes`** are still in the `ui` layer. They move to `project/` with the
  first area that uses them.
- That a component reads no data and a section does. No file carries `.page` or `.section` yet,
  so the rule has nothing to check; it starts with the first view moved.
- Style recipes. The name is reserved; how a recipe is declared is not decided here.
- `src/sections/` does not exist yet. It is created with its first section.
