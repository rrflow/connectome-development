# The shell is authored natively, and views are grouped by subject

**Status:** built and tested against engine `aad3d349`
**Date:** 2026-12-16

## Why

Owner, 2026-12-16: "REWRITE EXISTING IF NECESSARY", "ensuring my that UI is properly
back to its colors and qualityt which then needed to properly be split into taxonomy
for clear UI that is tab navigated, or properly tooltips or popup modals", and that today's app is
"a regression" from the client it came from. The screens were compared
with the captures of the original in `tests/visual/baseline/inherited/38142b7`.

## What was wrong, and what it is now

| Before | Now |
|---|---|
| The query editor sat under Labs and the table explorer under Knowledge, behind an arrow menu | Query and Knowledge are areas of their own; a click opens the first view, and resting on an area names every view in it with what it is for |
| A project bar and a tab bar were stacked, with the instance ID and three text buttons | One bar: the project, the area's tabs, the engine's state, and three icons with tooltips; the instance ID is in the state's menu |
| Panes were filled slabs | Panes lie on the page, divided by a line |
| The gradient ran from teal to orange and passed through brown | It runs between neighbouring oranges; teal is the glow and the types |
| One look | Settings has Colors: teal and orange, or the original violet |

Areas are still the route folders. Moved: query, functions and parameters to `query/`;
flights to `reasoning/`; visuals to `overview/`; storage to `engine/`; principals and
policies to `access/`. Their old addresses forward.

## Rewritten

`src/shell/**` (menus, title bar, command palette, project finder, settings and its
tabs, console, update notice, the saved-settings store), `src/screens/connectome`,
`src/features/overview`, `NavigationIcon` and `TopGlow`. About 4,700 lines last written
by the upstream client were replaced.

Defects of the inherited code that went with it: the connection list ignored the arrow
keys and Enter; the title bar added a resize listener on every draw and removed none;
the engine console rendered log text as HTML without escaping it; a held Ctrl key
stayed marked after the window lost focus.

## Namespaces

The Projects window reads the engine's own namespaces (`rrflow namespace`), creates and
deletes them, shows empty ones and projects added outside Connectome, and moves a
stopped project through the engine.

## Evidence

- 71 browser tests, four whole runs in a row, the native unit tests, clippy and `pnpm check`.
- The live tests against engine `aad3d349`, including
  `named_projects_share_one_engine_across_namespaces_and_stop_alone`.
- The desktop preview on a real engine: namespaces, the finders, every settings tab, the
  overview and the query screens were looked at.

## A failure met

The test that adds a principal failed about once in four whole runs and never alone. Its
trace showed the focus back on the sidebar: the new hover menu trapped the focus and
returned it to the sidebar on closing, which would have pulled a person out of the field
they were typing in. The menu no longer touches the focus, and a test holds that. The
role picker also opens on every click now, where a second click used to close it.

## Not done

- The query screens, shared utilities, editor and inputs still hold upstream code.
- The violet look and macOS were not looked at in the application; the light scheme was,
  on the overview and the table explorer.
- Views below the tabs still explain themselves in paragraphs; only the bar and the
  navigation moved that into tooltips.
