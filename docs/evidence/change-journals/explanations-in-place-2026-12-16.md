# Explanations open beside the title

**Status:** built and tested against engine `aad3d349`
**Date:** 2026-12-16

## Why

Owner, 2026-12-16: the UI must "properly be split into taxonomy for clear UI that is tab
navigated, or properly tooltips or popup modals". Most pages opened with a paragraph about
what they are, above the thing itself.

## Changed

- `src/shared/ui/Explained.tsx`: a title with a mark beside it. Resting on the mark, a press,
  or Tab opens the explanation; Escape closes it.
- 37 page and panel introductions moved there, and the description of every `Section` that has
  content. A section with nothing in it still shows its words in place.
- What is experimental is one badge with the engine's own words behind it, and no longer a
  blue box for each capability.
- What to know before acting, errors, refusals and what the engine answered stay on the page.

## Defects seen in the desktop application and fixed

- The tab that is open covered its own page with its hint after a click.
- A project's own address shows Home, and the sidebar marked nothing.
- Table stripes, switches and disabled buttons were a warm grey from the component library
  beside the blue-green neutrals. The violet look has its own set.
- A graph's hint ran under its zoom buttons in a narrow pane. Both are one row now
  (`src/shared/ui/graph/GraphHeader.tsx`).

- On Tables, "Open the schema" was cut off; on API reference, the chosen client's second line
  could not be read on its orange tile.

## The desktop capture

`tests/visual/capture-native.mjs` still pressed the menu names from before the areas, so since
#177 every step that opened a view by its name had failed. It now opens an area and then a tab,
captures every tab of every area, and a partial capture (`--only`) finds the views it needs.

## Evidence

- Browser tests: an explanation opens by pointer and by keyboard and closes on Escape; the
  Projects window does not open on its own explanation; Home is marked at a project's own
  address; a graph's hint stays clear of its buttons at three widths.
- All 35 views captured in the desktop application on a real engine, in the dark and the light
  look. A whole dark capture failed at four steps, each a fault of the tool; each passed on its
  own after its repair. A whole capture was not run again.

## Not done

- The violet look was not opened in the desktop application.
- System > Cluster history answers "permission denied" on every installed project. The engine's
  own client addresses that read as engram, then instance, and grants cover paths that begin
  with the instance. The engine's test of it runs without access control. It is an engine
  defect and is repaired there.
