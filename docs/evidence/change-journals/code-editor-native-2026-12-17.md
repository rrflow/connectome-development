# The code editor is authored natively, and keeps what a person types

**Status:** built; the engine is pinned at `92212b71`
**Date:** 2026-12-17

## Why

Owner, 2026-12-16: "resume getting rrflow natively supporting all the remaining code in
connectome". The editor under the Query view, Functions, record contents and every sample of code
was the upstream client's.

## Rewritten

| File | Subject |
|---|---|
| `shared/ui/editor/useEditorView.ts` | one CodeMirror editor, kept in step with its options |
| `shared/ui/editor/CodeEditor.tsx`, `CodeInput.tsx` | a whole editor, and a form's field |
| `shared/ui/editor/editor.module.scss` | the look of both |
| `editor/core/setup.ts`, `theme.ts`, `folding.ts`, `icons.ts`, `record-links.ts` | what editors are made of |

A change Connectome makes itself carries a mark, so a person's typing is never taken for one. The
old editor instead stopped listening for a frame around each of its own changes.

## Defects fixed

- What was typed within a frame of the editor appearing, or of its contents being set, was shown
  and not kept.
- Changing the language, the theme or a setting rebuilt some editors: what had been typed could
  no longer be undone, and one undo could empty the text.
- With "Auto-collapse depth" set, each key folded again and moved the cursor.
- A form's code field kept the handler it was made with, so a later change of the form was not
  seen; its user worked around that.
- A graph drawn before its panel had its room stayed as narrow as the panel was then. Six of 31
  earlier captures of the Schema diagram show it squashed against its left edge. A drawing now
  follows its own panel and not only the window.

## Evidence

- `tests/smoke/code-editor.spec.ts`: three tests, each failing on the old editor.
- `tests/smoke/view-routing.spec.ts`: a graph fills its panel when only the panel changes; failed
  before the fix.
- `scripts/test-editor-folding.mjs`: where folded parts open.
- The Query view's captures before and after, in both looks: none changed beyond 0.1% of pixels.
- Functions, API reference, Explorer, Schema and Vectors captured on a real engine.

## Not done

- Not tried with an input method such as Japanese, nor on a Mac.
