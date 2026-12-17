import {
	ensureSyntaxTree,
	foldable,
	foldEffect,
	foldedRanges,
	unfoldEffect,
} from "@codemirror/language";
import type { StateEffect } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";

/** How long reading a text may hold the window up before its end is left unfolded. */
const READ_MS = 200;

/** Where each object or list that is `depth` levels deep opens. Text in quotes opens nothing. */
export function openersAt(text: string, depth: number): number[] {
	const found: number[] = [];
	let level = 0;
	for (let at = 0; at < text.length; at++) {
		const char = text[at];
		if (char === '"') {
			for (at++; at < text.length && text[at] !== '"'; at++) if (text[at] === "\\") at++;
		} else if (char === "{" || char === "[") {
			level++;
			if (level === depth) found.push(at);
		} else if (char === "}" || char === "]") {
			level = Math.max(0, level - 1);
		}
	}
	return found;
}

/**
 * Folds every object and list that is `depth` levels deep, and unfolds the
 * rest; 0 folds none. The cursor stays where it is.
 */
export function foldAtDepth(view: EditorView, depth: number) {
	const { state } = view;
	const effects: StateEffect<{ from: number; to: number }>[] = [];
	for (let fold = foldedRanges(state).iter(); fold.value; fold.next()) {
		effects.push(unfoldEffect.of({ from: fold.from, to: fold.to }));
	}
	if (depth > 0) {
		// What can be folded is known only where the text has been read.
		ensureSyntaxTree(state, state.doc.length, READ_MS);
		for (const opener of openersAt(state.doc.toString(), depth)) {
			const line = state.doc.lineAt(opener);
			const range = foldable(state, line.from, line.to);
			if (range) effects.push(foldEffect.of(range));
		}
	}
	if (effects.length > 0) view.dispatch({ effects });
}
