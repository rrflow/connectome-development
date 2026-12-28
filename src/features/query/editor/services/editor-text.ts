import type { EditorView } from "@codemirror/view";

/** Replaces the whole script, as one change that undo takes back. */
export function setEditorText(editor: EditorView, text: string) {
	editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: text } });
}
