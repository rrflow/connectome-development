import type { EditorView } from "@codemirror/view";
import { layout, readScript } from "~/editor/rrflowql";

/**
 * Lays out each query of the script, or each one the selection touches, one
 * clause per line. Only whitespace changes. A query with a note inside it is
 * left as written, because laying it out would move the note, and so is a
 * transaction program, which is not one query.
 */
export function formatScript(view: EditorView, selection?: { from: number; to: number }) {
	const doc = view.state.doc.toString();
	const script = readScript(doc);
	const changes = script.queries
		.filter((query) => !query.program)
		.filter((query) => !selection || (query.from < selection.to && query.to > selection.from))
		.filter(
			(query) => !script.notes.some((note) => note.from > query.from && note.to < query.to),
		)
		.map((query) => ({
			from: query.from,
			to: query.to,
			insert: layout(doc.slice(query.from, query.to)),
		}))
		.filter((change) => change.insert !== doc.slice(change.from, change.to));
	if (changes.length > 0) view.dispatch({ changes });
}
