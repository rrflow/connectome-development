# The engine's measurements are shown, copied and saved

**Status:** built
**Date:** 2026-12-29

## Why

Owner, 2026-12-29: "but i need true dev UI for measurements, when things are runnigns our staff
builds should let me see it all non technical views so we can easily absorb and copy and identify
bottlenecks export to file".

Until the engine's `metrics-read` (engine pull request 702) there was no measurement for a view to
show. This is the first view of it.

## What changed

| Where | What |
|---|---|
| engine pin | `748fcff4` to `0bcafb98`: `src-tauri/Cargo.toml`, `package.json`, both lock files, the three fixtures rewritten from the engine at the pin (one line each, plus `metrics-read` in the offer) |
| `src-tauri/src/rrd/client/developer.rs` | `metrics()`: the engine's answer as it gave it |
| `src-tauri/src/rrd/developer.rs` | the Developer area's four commands, moved out of `rrd.rs`, which the new command took to 801 lines against a limit of 800; `rrd_metrics` is the new one |
| `src/devkit/measure.ts` | the view's words, with no screen in them: how a length of time reads, "usually up to", the order of the rows, what stands out, the copied text and the saved file |
| `src/devkit/Measurements.tsx` | the screen: eight figures, what stands out, where the time went, writes; "Copy as text" and "Save to a file" |
| `src/routes/runtime/$id/developer/measurements.tsx` | the third tab of Developer |
| `src/rrflow/views.ts`, `scripts/view-registry-at-the-pin.json` | the view needs `metrics-read`; it is ready at the pin |

The view is open to a session that holds the engine's `diagnostics_read` permission, which is the
permission the engine asks for the operation. It is held back for any other session and for an
engine from before the operation.

## What the screen says

- Eight figures: requests answered, refused, being answered now; writes waiting now, the longest
  wait to write, writes turned away; memory; processor time used.
- "What stands out", each as one sentence: writes waiting now; writes turned away; a write that
  waited a second or more; one kind of request taking half or more of all the time (said only when
  that time is a second or more); the three slowest kinds of request at a second or more; a kind of
  request refused half the time or more. "Nothing stands out" when none holds.
- Where the time went: one row for each kind of request, the one that took the most time in all
  first, with how many, how many refused, the time half finished within, the slowest, the time in
  all and its share.
- Writes: those given their turn and those turned away, with the usual and the longest wait.

"Usually up to" is the upper bound of the bucket holding the middle request, never above the
slowest: the engine keeps sixteen buckets, not each request.

## Surfaced while building

- The first rule for "took N% of all the time" spoke on a quiet engine: 54% of 21 milliseconds. The
  test for a quiet engine caught it; the rule now needs a second or more.
- The browser test first waited for a download. Chromium has the system's save window, so nothing
  downloads; the test now stands in for that window and reads what was written.

## Every view, before and after

`tests/smoke/every-view.capture.spec.ts` on this branch against the captures of `b18115c6`:
37 pairs, 34 identical, 3 differing by under 0.1% of their pixels, none changed, none missing, and
one new view.

| View | What differs |
|---|---|
| Developer, Features and Developer, Branches | the tab strip has a third tab, "Measurements" |
| System, API reference | "105 operations" reads "106 operations" |

The capture shows the new view refused, as it shows Branches: the capture runs in a browser, where
there is no engine to ask. The screen with figures is shown by `tests/smoke/measurements.spec.ts`.

## Checks

- `pnpm check`: pass (three warnings that were there before)
- `pnpm build`: pass
- `pnpm exec playwright test`: 109 passed, 1 skipped (the capture)
- `node --test scripts/test-measure.mjs`: 7 passed; `scripts/test-permissions.mjs`: 11 passed
- `cargo test --manifest-path src-tauri/Cargo.toml`: 117 passed, 54 ignored
- against the engine at the pin: `process::offer`, `process::values`, `process::language` (4 passed),
  `process::developer` (2 passed, one of them new: the engine's count for a request rose by three
  after this client sent three)
- `cargo clippy --all-targets -- -D warnings` in `src-tauri`: clean

## Not done

- The desktop application was not opened. The view was seen in the browser tests on made-up figures,
  and the native call was run against a real engine by test.
- The figures are since the engine started; nothing shows them over time, and nothing shows what
  holds the writer. The engine does not give either yet.
- The copied text and the saved file are English and use the machine's own time zone only in the
  screen, not in the file, which is in UTC.
