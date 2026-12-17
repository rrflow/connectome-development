import { syntaxTree } from "@codemirror/language";
import { type Extension, Prec, type Range } from "@codemirror/state";
import {
	Decoration,
	type DecorationSet,
	EditorView,
	ViewPlugin,
	type ViewUpdate,
} from "@codemirror/view";
import { isModKey } from "~/shell/window/mod-key";

const RECORD = "RecordId";
const LINK = Decoration.mark({
	class: "cm-record-link",
	attributes: { title: "Cmd/Ctrl + Click to open record" },
});

function linksIn(view: EditorView): DecorationSet {
	const links: Range<Decoration>[] = [];
	for (const { from, to } of view.visibleRanges) {
		syntaxTree(view.state).iterate({
			from,
			to,
			enter: ({ name, from, to }) => {
				if (name === RECORD) links.push(LINK.range(from, to));
			},
		});
	}
	return Decoration.set(links, true);
}

/** Marks the records on screen, also once the text around them has been read. */
const marks = ViewPlugin.fromClass(
	class {
		links: DecorationSet;

		constructor(view: EditorView) {
			this.links = linksIn(view);
		}

		update(update: ViewUpdate) {
			const read = syntaxTree(update.startState) !== syntaxTree(update.state);
			if (read || update.docChanged || update.viewportChanged) {
				this.links = linksIn(update.view);
			}
		}
	},
	{ decorations: ({ links }) => links },
);

/** The record written at a place in the text, as `kind:id`. */
function recordAt(view: EditorView, at: number): string | undefined {
	for (let node = syntaxTree(view.state).resolveInner(at, 1); node.parent; node = node.parent) {
		if (node.name === RECORD) return view.state.sliceDoc(node.from, node.to);
	}
}

/** Makes the records a script names into links, opened with Cmd or Ctrl and a click. */
export const recordLinks = (open: (record: string) => void): Extension => [
	marks,
	Prec.highest(
		EditorView.domEventHandlers({
			mousedown: (event, view) => {
				if (!isModKey(event)) return false;
				const at = view.posAtCoords({ x: event.clientX, y: event.clientY });
				const record = at === null ? undefined : recordAt(view, at);
				if (!record) return false;
				open(record);
				return true;
			},
		}),
	),
];
