import classes from "./style.module.scss";

// TODO Split into multiple files

import { Compartment, EditorState, type Extension, Prec } from "@codemirror/state";
import { EditorView, keymap, placeholder as ph } from "@codemirror/view";
import {
	ActionIcon,
	Group,
	InputBase,
	type InputBaseProps,
	Pill,
	PillsInput,
	type PillsInputProps,
	Text,
	TextInput,
} from "@mantine/core";
import { clamp, useInputState } from "@mantine/hooks";
import clsx from "clsx";
import { type FocusEvent, type HTMLAttributes, type KeyboardEvent, useEffect, useRef } from "react";
import { acceptWithTab, editorTheme, inputBase } from "~/editor";
import { rrflowql } from "~/editor/rrflowql";
import { useStable } from "~/hooks/state/stable";
import { useIsLight, useTheme } from "~/hooks/ui/theme";
import { focusWhenVisible } from "~/shared/util/platform/visibility";
import { useConfigStore } from "~/shell/stores/config";

export interface CodeInputProps
	extends InputBaseProps,
		Omit<HTMLAttributes<HTMLDivElement>, "style" | "value" | "onChange"> {
	value: string;
	height?: number;
	autoFocus?: boolean;
	placeholder?: string;
	readOnly?: boolean;
	extensions?: Extension;
	onChange: (value: string) => void;
	onMount?: (editor: EditorView) => void;
	onSubmit?: () => void;
}

export function CodeInput({
	value,
	height,
	autoFocus,
	readOnly,
	extensions,
	disabled,
	multiline,
	className,
	placeholder,
	onChange,
	onMount,
	onSubmit,
	...rest
}: CodeInputProps) {
	const ref = useRef<HTMLDivElement | null>(null);
	const editorRef = useRef<{
		editor: EditorView;
		readOnlyComp: Compartment;
		fallbackComp: Compartment;
		keymapsComp: Compartment;
		themeComp: Compartment;
	}>();

	const colorScheme = useTheme();
	const syntaxTheme = useConfigStore((s) => s.settings.appearance.syntaxTheme);

	// biome-ignore lint/correctness/useExhaustiveDependencies: One-time initialization
	useEffect(() => {
		if (!ref.current) return;

		const readOnlyComp = new Compartment();
		const fallbackComp = new Compartment();
		const keymapsComp = new Compartment();
		const themeComp = new Compartment();

		const changeHandler = EditorView.updateListener.of((update) => {
			if (update.docChanged) {
				onChange?.(update.state.doc.toString());
			}
		});

		const initialState = EditorState.create({
			doc: value,
			extensions: [
				inputBase(),
				changeHandler,
				extensions || rrflowql(),
				themeComp.of(editorTheme(colorScheme, syntaxTheme)),
				readOnlyComp.of(EditorState.readOnly.of(!!disabled || !!readOnly)),
				fallbackComp.of(placeholder ? ph(placeholder) : []),
				keymapsComp.of([]),
			],
		});

		const editor = new EditorView({
			state: initialState,
			parent: ref.current,
		});

		editorRef.current = {
			editor,
			readOnlyComp,
			fallbackComp,
			keymapsComp,
			themeComp,
		};

		const stopFocusing = autoFocus ? focusWhenVisible(editor) : undefined;

		onMount?.(editor);

		return () => {
			stopFocusing?.();
			editor.destroy();
		};
	}, []);

	useEffect(() => {
		if (!editorRef.current) return;

		const { editor } = editorRef.current;

		if (value === editor.state.doc.toString()) {
			return;
		}

		const transaction = editor.state.update({
			changes: {
				from: 0,
				to: editor.state.doc.length,
				insert: value,
			},
			effects: [EditorView.scrollIntoView(0)],
		});

		editor.dispatch(transaction);
	}, [value]);

	useEffect(() => {
		if (!editorRef.current) return;

		const { editor, readOnlyComp } = editorRef.current;
		const editableExt = EditorState.readOnly.of(!!disabled || !!readOnly);

		editor.dispatch({
			effects: readOnlyComp.reconfigure(editableExt),
		});
	}, [disabled, readOnly]);

	useEffect(() => {
		if (!editorRef.current) return;

		const { editor, fallbackComp } = editorRef.current;
		const fallbackExt = placeholder ? ph(placeholder) : [];

		editor.dispatch({
			effects: fallbackComp.reconfigure(fallbackExt),
		});
	}, [placeholder]);

	useEffect(() => {
		if (!editorRef.current) return;

		const { editor, keymapsComp } = editorRef.current;
		const value = Prec.highest(
			keymap.of(
				multiline
					? [acceptWithTab]
					: [
							{
								key: "Enter",
								run: () => {
									onSubmit?.();
									return true;
								},
							},
						],
			),
		);

		editor.dispatch({
			effects: keymapsComp.reconfigure(value),
		});
	}, [multiline, onSubmit]);

	useEffect(() => {
		if (!editorRef.current) return;

		const { editor, themeComp } = editorRef.current;

		editor.dispatch({
			effects: themeComp.reconfigure(editorTheme(colorScheme, syntaxTheme)),
		});
	}, [colorScheme, syntaxTheme]);

	return (
		<InputBase
			ref={ref}
			component="div"
			multiline
			className={clsx(classes.codeInput, className)}
			disabled={disabled}
			__vars={{
				"--height": height ? `${height}px` : undefined,
			}}
			{...rest}
		/>
	);
}
