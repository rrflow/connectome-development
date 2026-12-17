import {
	acceptCompletion,
	autocompletion,
	closeBrackets,
	closeBracketsKeymap,
	completionKeymap,
} from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab, redo } from "@codemirror/commands";
import {
	bracketMatching,
	codeFolding,
	foldGutter,
	foldKeymap,
	indentOnInput,
	indentUnit,
} from "@codemirror/language";
import { highlightSelectionMatches, searchKeymap } from "@codemirror/search";
import { EditorState, type Extension } from "@codemirror/state";
import {
	crosshairCursor,
	drawSelection,
	dropCursor,
	EditorView,
	highlightActiveLineGutter,
	highlightSpecialChars,
	type KeyBinding,
	keymap,
	rectangularSelection,
} from "@codemirror/view";
import { indentationMarkers } from "@replit/codemirror-indentation-markers";

/** Tab takes the completion that is offered; with none it does what it does elsewhere. */
export const ACCEPT_WITH_TAB: KeyBinding = { key: "Tab", run: acceptCompletion };

/** Undo and redo by the keys of every system, so either habit works on any. */
const HISTORY: readonly KeyBinding[] = [
	...historyKeymap,
	{ key: "Mod-Shift-z", run: redo, preventDefault: true },
	{ key: "Mod-y", run: redo, preventDefault: true },
];

/** What every editor has, whatever its size. */
const TYPING: Extension = [
	highlightSpecialChars(),
	drawSelection(),
	indentOnInput(),
	bracketMatching(),
	closeBrackets(),
	indentUnit.of("    "),
	EditorView.lineWrapping,
];

const LINE = "var(--connectome-indent-color)";
const ACTIVE_LINE = "var(--connectome-indent-active-color)";

/** An editor with room for folding, searching, several cursors and completions. */
export const FULL_EDITOR: Extension = [
	TYPING,
	highlightActiveLineGutter(),
	codeFolding(),
	foldGutter(),
	dropCursor(),
	autocompletion(),
	EditorState.allowMultipleSelections.of(true),
	rectangularSelection(),
	crosshairCursor(),
	indentationMarkers({
		colors: { light: LINE, dark: LINE, activeLight: ACTIVE_LINE, activeDark: ACTIVE_LINE },
	}),
	highlightSelectionMatches({ highlightWordAroundCursor: true, wholeWords: true }),
	keymap.of([
		ACCEPT_WITH_TAB,
		indentWithTab,
		...closeBracketsKeymap,
		...defaultKeymap,
		...searchKeymap,
		...HISTORY,
		...foldKeymap,
		...completionKeymap,
	]),
];

/** A form's field. Tab leaves it, as it leaves any other field. */
export const SMALL_EDITOR: Extension = [
	TYPING,
	history(),
	keymap.of([...closeBracketsKeymap, ...HISTORY, ...defaultKeymap]),
];
