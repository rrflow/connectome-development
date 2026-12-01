import { syntaxTree } from "@codemirror/language";
import { type Extension, Prec, RangeSetBuilder } from "@codemirror/state";
import {
	Decoration,
	type DecorationSet,
	EditorView,
	ViewPlugin,
	type ViewUpdate,
} from "@codemirror/view";
import { parseReference, type RecordReference } from "~/rrflow/client/references";
import { isModKey } from "~/shared/util/text/helpers";

const LINK = Decoration.mark({
	class: "cm-record-link",
	attributes: { title: "Ctrl/⌘ + click to inspect this record" },
});

/** The record a JSON string literal names, if it names one. */
function referenceIn(literal: string): RecordReference | null {
	try {
		const value: unknown = JSON.parse(literal);
		return typeof value === "string" ? parseReference(value) : null;
	} catch {
		return null;
	}
}

function links(view: EditorView): DecorationSet {
	const builder = new RangeSetBuilder<Decoration>();
	for (const { from, to } of view.visibleRanges) {
		syntaxTree(view.state).iterate({
			from,
			to,
			enter: (node) => {
				if (node.name !== "String") return;
				if (referenceIn(view.state.sliceDoc(node.from, node.to))) {
					builder.add(node.from, node.to, LINK);
				}
			},
		});
	}
	return builder.finish();
}

/**
 * In a JSON result, every string that names a record or relation is a link:
 * Ctrl/⌘ + click opens it in the inspector.
 */
export const referenceLinks = (onOpen: (reference: RecordReference) => void): Extension => [
	ViewPlugin.fromClass(
		class {
			decorations: DecorationSet;
			constructor(view: EditorView) {
				this.decorations = links(view);
			}
			update(update: ViewUpdate) {
				if (update.docChanged || update.viewportChanged)
					this.decorations = links(update.view);
			}
		},
		{ decorations: (plugin) => plugin.decorations },
	),
	Prec.highest(
		EditorView.domEventHandlers({
			mousedown: (event, view) => {
				if (!isModKey(event)) return false;
				const position = view.posAtCoords({ x: event.clientX, y: event.clientY });
				if (position === null) return false;
				let node = syntaxTree(view.state).resolveInner(position, 1);
				while (node.name !== "String" && node.parent) node = node.parent;
				if (node.name !== "String") return false;
				const reference = referenceIn(view.state.sliceDoc(node.from, node.to));
				if (!reference) return false;
				onOpen(reference);
				return true;
			},
		}),
	),
];
