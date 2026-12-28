import type { EditorView } from "@codemirror/view";
import { layoutChanges } from "~/rrflow/ql/format";

/**
 * Lays out each query of the script, or each one the selection touches, one
 * clause per line. Only whitespace changes; `layoutChanges` says which
 * queries are left as written.
 */
export function formatScript(view: EditorView, selection?: { from: number; to: number }) {
	const changes = layoutChanges(view.state.doc.toString(), selection);
	if (changes.length > 0) view.dispatch({ changes });
}
