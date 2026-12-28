import { forceLinting } from "@codemirror/lint";
import {
	Annotation,
	Compartment,
	EditorState,
	type Extension,
	type StateField,
	Transaction,
} from "@codemirror/state";
import { EditorView, type ViewUpdate } from "@codemirror/view";
import equal from "fast-deep-equal";
import { useEffect, useRef, useState } from "react";
import { focusWhenVisible } from "../../platform/visibility.ts";
import { useStable } from "../../shared/hooks/useStable.ts";

/** An editor's state as it can be kept: its text, its selection and the `fields` asked for. */
export interface StateSnapshot {
	doc: string;
	selection?: { main: number; ranges: { anchor: number; head: number }[] };
	[field: string]: unknown;
}

// biome-ignore lint/suspicious/noExplicitAny: CodeMirror names the fields of a kept state this way
export type KeptFields = Record<string, StateField<any>>;

/** Marks a change Connectome made itself, which is not reported as a person's. */
const Ours = Annotation.define<true>();

export interface EditorViewOptions {
	/** The text to show. Other text replaces what is there, which can be undone. */
	value?: string;
	/** A whole state to show, for an editor that is kept. It replaces `value`. */
	state?: StateSnapshot;
	/** What a kept state holds beside its text and selection. */
	fields?: KeptFields;
	/** What the editor is made of. Changing it keeps the text, the selection and what can be undone. */
	extensions: Extension;
	autoFocus?: boolean;
	/** Hears every change of text or selection a person makes. */
	onChange?: (text: string, snapshot: StateSnapshot, state: EditorState) => void;
	/** Called each time Connectome has put other contents in, the first included. */
	onFilled?: (view: EditorView) => void;
	onMount?: (view: EditorView) => void;
}

/** One CodeMirror editor, kept in step with its options. Give `element` to the box it fills. */
export function useEditorView(options: EditorViewOptions) {
	const { value, state, fields, extensions, autoFocus } = options;
	const element = useRef<HTMLDivElement>(null);
	const view = useRef<EditorView>();
	const [setup] = useState(() => new Compartment());
	const current = useRef(extensions);
	/** The state last reported, which comes back as `state` and needs no comparing. */
	const reported = useRef<StateSnapshot>();

	const heard = useStable((update: ViewUpdate) => {
		if (!update.docChanged && !update.selectionSet) return;
		if (update.transactions.some((transaction) => transaction.annotation(Ours))) return;
		const text = update.state.doc.toString();
		const snapshot: StateSnapshot = state ? update.state.toJSON(fields) : { doc: text };
		reported.current = snapshot;
		options.onChange?.(text, snapshot, update.state);
	});

	const filled = useStable((editor: EditorView) => {
		forceLinting(editor);
		options.onFilled?.(editor);
	});

	const create = () => {
		const config = {
			extensions: [setup.of(current.current), EditorView.updateListener.of(heard)],
		};
		return state ? EditorState.fromJSON(state, config, fields) : EditorState.create(config);
	};

	// biome-ignore lint/correctness/useExhaustiveDependencies: made once; the effects below keep it in step
	useEffect(() => {
		const parent = element.current;
		if (!parent) return;
		const editor = new EditorView({ parent, state: create() });
		view.current = editor;
		// CodeMirror draws only the beginning of a text it starts with while the
		// editor is off screen, and all of one that is put in. A page of samples
		// is then searched whole and does not grow as it is scrolled.
		if (value && !state) {
			editor.dispatch({
				changes: { from: 0, insert: value },
				annotations: [Ours.of(true), Transaction.addToHistory.of(false)],
			});
		}
		options.onMount?.(editor);
		filled(editor);
		return () => {
			view.current = undefined;
			editor.destroy();
		};
	}, []);

	useEffect(() => {
		if (current.current === extensions) return;
		current.current = extensions;
		view.current?.dispatch({ effects: setup.reconfigure(extensions) });
		if (view.current) forceLinting(view.current);
	}, [extensions, setup]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: replaced only when another state is given
	useEffect(() => {
		const editor = view.current;
		if (!editor || !state || state === reported.current) return;
		if (equal(editor.state.toJSON(fields), state)) return;
		reported.current = undefined;
		editor.setState(create());
		filled(editor);
	}, [state, fields]);

	useEffect(() => {
		const editor = view.current;
		if (!editor || value === undefined || value === editor.state.doc.toString()) return;
		editor.dispatch({
			changes: { from: 0, to: editor.state.doc.length, insert: value },
			annotations: Ours.of(true),
		});
		// Other contents are read from their top. Only the editor's own box moves,
		// never the page around it.
		editor.scrollDOM.scrollTo({ top: 0, left: 0 });
		filled(editor);
	}, [value]);

	useEffect(() => {
		if (autoFocus && view.current) return focusWhenVisible(view.current);
	}, [autoFocus]);

	return { element, view };
}
