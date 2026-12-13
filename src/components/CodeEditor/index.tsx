import { history } from "@codemirror/commands";
import { forceLinting } from "@codemirror/lint";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import { EditorView, lineNumbers as renderLineNumbers, ViewUpdate } from "@codemirror/view";
import { Box, type BoxProps } from "@mantine/core";
import clsx from "clsx";
import equal from "fast-deep-equal";
import { useEffect, useMemo, useRef } from "react";
import { editorBase } from "~/editor/core/base";
import { applyAutoFolding } from "~/editor/core/folding";
import { editorTheme } from "~/editor/core/theme";
import { useSetting } from "~/hooks/app/config";
import { useStable } from "~/hooks/state/stable";
import { useTheme } from "~/hooks/ui/theme";
import { focusWhenVisible } from "~/shared/util/platform/visibility";
import { useConfigStore } from "~/shell/stores/config";
import classes from "./style.module.scss";

export type StateSnapshot = {
	doc: string;
	selection?: { ranges: { anchor: number; head: number }[] };
	[key: string]: any;
};

export interface CodeEditorProps extends BoxProps {
	value?: string;
	state?: StateSnapshot;
	extensions?: Extension[];
	readOnly?: boolean;
	autoFocus?: boolean;
	lineNumbers?: boolean;
	autoCollapseDepth?: number;
	serialize?: Record<string, any>;
	onMount?: (editor: EditorView) => void;
	onChange?: (value: string, snapshot: StateSnapshot, state: EditorState) => void;
}

export function CodeEditor(props: CodeEditorProps) {
	const {
		value,
		state,
		onChange,
		extensions,
		className,
		readOnly,
		autoFocus,
		lineNumbers,
		autoCollapseDepth,
		serialize,
		onMount,
		...rest
	} = props;

	const colorScheme = useTheme();
	const syntaxTheme = useConfigStore((s) => s.settings.appearance.syntaxTheme);
	const elementRef = useRef<HTMLDivElement | null>(null);
	const editorRef = useRef<EditorView>();
	const initializedRef = useRef(false);
	const preventChangeNotificationsRef = useRef(true);
	const [editorScale] = useSetting("appearance", "editorScale");
	const [defaultAutoCollapseDepth] = useSetting("appearance", "autoCollapseDepth");
	const effectiveAutoCollapseDepth = autoCollapseDepth ?? defaultAutoCollapseDepth;
	const textSize = Math.floor(15 * (editorScale / 100));

	// Persistent extension compartment
	const internalCompartment = useRef(new Compartment());
	const externalCompartment = useRef(new Compartment());
	const handleChange = useStable((update: ViewUpdate) => {
		// Only notify changes if initialization is complete AND we're not preventing notifications
		if (initializedRef.current && !preventChangeNotificationsRef.current) {
			onChange?.(update.state.doc.toString(), update.state.toJSON(serialize), update.state);
		}
	});

	// The internally controlled extensions
	const internalExtensions = useMemo(
		() => [
			editorBase(),
			history({ newGroupDelay: 250 }),
			EditorState.readOnly.of(!!readOnly),
			editorTheme(colorScheme, syntaxTheme),
			lineNumbers ? renderLineNumbers() : [],
			EditorView.updateListener.of((update) => {
				if (update.docChanged || update.selectionSet) {
					handleChange(update);
				}
			}),
		],
		[readOnly, colorScheme, syntaxTheme, lineNumbers],
	);

	// Create the editor
	useEffect(() => {
		if (!elementRef.current) return;

		// A new editor starts at its top. `EditorView.scrollIntoView` would also
		// scroll every scrollable ancestor, so a page of code blocks jumped to
		// whichever block mounted last.
		const editor = new EditorView({
			parent: elementRef.current,
			state: EditorState.create(),
		});

		editorRef.current = editor;

		return () => {
			editor.destroy();
		};
	}, []);

	// Update editor state when state prop changes
	useEffect(() => {
		if (!editorRef.current) return;

		const editor = editorRef.current;
		const current = editor.state.toJSON(serialize);

		// Skip if state hasn't changed
		if (initializedRef.current && equal(current, state)) {
			return;
		}

		// Prevent change notifications while we're setting state
		preventChangeNotificationsRef.current = true;

		const combined = [
			internalCompartment.current.of(internalExtensions),
			externalCompartment.current.of(extensions ?? []),
		];

		// Without a saved state the editor is rebuilt around the text it shows.
		// Extensions can arrive after the first render, a language that loads
		// on demand for one, and a rebuild from nothing emptied the editor.
		const newState = state
			? EditorState.fromJSON(state, { extensions: combined }, serialize)
			: EditorState.create({
					doc: editor.state.doc,
					extensions: combined,
				});

		editor.setState(newState);
		forceLinting(editor);

		// After state is set, allow change notifications to proceed
		requestAnimationFrame(() => {
			preventChangeNotificationsRef.current = false;
		});
	}, [state, internalExtensions, extensions, serialize]);

	// Update textual editor contents
	useEffect(() => {
		if (!editorRef.current || value === undefined) return;

		const editor = editorRef.current;

		if (value === editor.state.doc.toString()) {
			return;
		}

		// Prevent change notifications while we're updating content
		preventChangeNotificationsRef.current = true;

		const transaction = editor.state.update({
			changes: {
				from: 0,
				to: editor.state.doc.length,
				insert: value,
			},
		});

		editor.dispatch(transaction);
		// Replaced content is read from its top; only the editor's own scroller
		// moves, never the page around it.
		editor.scrollDOM.scrollTop = 0;
		editor.scrollDOM.scrollLeft = 0;
		forceLinting(editor);

		// After content is updated, allow change notifications to proceed
		requestAnimationFrame(() => {
			preventChangeNotificationsRef.current = false;
		});
	}, [value]);

	// Update internal extension state
	useEffect(() => {
		if (!editorRef.current) return;

		preventChangeNotificationsRef.current = true;

		editorRef.current.dispatch({
			effects: internalCompartment.current?.reconfigure(internalExtensions),
		});

		requestAnimationFrame(() => {
			preventChangeNotificationsRef.current = false;
		});
	}, [internalExtensions]);

	// Update external extension state
	useEffect(() => {
		if (!editorRef.current) return;

		preventChangeNotificationsRef.current = true;

		editorRef.current.dispatch({
			effects: externalCompartment.current?.reconfigure(extensions ?? []),
		});

		requestAnimationFrame(() => {
			preventChangeNotificationsRef.current = false;
		});
	}, [extensions]);

	// Automatically focus the editor
	useEffect(() => {
		if (!editorRef.current) return;

		const editor = editorRef.current;

		if (autoFocus) return focusWhenVisible(editor);
	}, [autoFocus]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: value is needed to trigger re-render
	useEffect(() => {
		if (!editorRef.current || !initializedRef.current) return;
		applyAutoFolding(editorRef.current, effectiveAutoCollapseDepth);
	}, [effectiveAutoCollapseDepth, value]);

	// Complete one-time initialization
	// biome-ignore lint/correctness/useExhaustiveDependencies: effectiveAutoCollapseDepth is only needed for the first render
	useEffect(() => {
		if (!editorRef.current || initializedRef.current) return;

		const editor = editorRef.current;

		onMount?.(editor);

		// Apply initial auto-folding after mount
		applyAutoFolding(editor, effectiveAutoCollapseDepth);

		initializedRef.current = true;

		// Allow change notifications after initialization is complete
		requestAnimationFrame(() => {
			preventChangeNotificationsRef.current = false;
		});
	}, [onMount]);

	return (
		<Box
			ref={elementRef}
			className={clsx(classes.root, className)}
			fz={textSize}
			{...rest}
		/>
	);
}
