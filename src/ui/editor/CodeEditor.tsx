import { history } from "@codemirror/commands";
import { EditorState, type Extension } from "@codemirror/state";
import { lineNumbers as numbers } from "@codemirror/view";
import { Box, type BoxProps } from "@mantine/core";
import clsx from "clsx";
import { useEffect, useMemo } from "react";
import { useTheme } from "../../config/useColorScheme.ts";
import { useSetting } from "../../config/useSetting.ts";
import { foldAtDepth } from "../../editor/core/folding.ts";
import { FULL_EDITOR } from "../../editor/core/setup.ts";
import { editorColors } from "../../editor/core/theme.ts";
import classes from "./editor.module.scss";
import { type EditorViewOptions, useEditorView } from "./useEditorView";

/** The text size at an editor scale of 100%, in pixels. */
const TEXT_SIZE = 15;
/** Typing that pauses for this long can be undone on its own, in milliseconds. */
const UNDO_PAUSE = 250;

export interface CodeEditorProps
	extends BoxProps,
		Omit<EditorViewOptions, "extensions" | "onFilled"> {
	/** The language and whatever else this editor does. Keep it stable between renders. */
	extensions?: Extension[];
	readOnly?: boolean;
	lineNumbers?: boolean;
	/** From which depth objects and lists start folded; 0 folds none. The setting's when not given. */
	autoCollapseDepth?: number;
}

/** An editor for code: a script, a record's contents, or a sample that is only read. */
export function CodeEditor(props: CodeEditorProps) {
	const { value, state, fields, autoFocus, onChange, onMount, ...own } = props;
	const { extensions, className, readOnly, lineNumbers, autoCollapseDepth, ...box } = own;
	const colorScheme = useTheme();
	const [syntaxTheme] = useSetting("appearance", "syntaxTheme");
	const [scale] = useSetting("appearance", "editorScale");
	const [standardDepth] = useSetting("appearance", "autoCollapseDepth");
	const depth = autoCollapseDepth ?? standardDepth;

	const setup = useMemo(
		() => [
			FULL_EDITOR,
			history({ newGroupDelay: UNDO_PAUSE }),
			EditorState.readOnly.of(Boolean(readOnly)),
			editorColors(colorScheme, syntaxTheme),
			lineNumbers ? numbers() : [],
			extensions ?? [],
		],
		[readOnly, colorScheme, syntaxTheme, lineNumbers, extensions],
	);
	const { element, view } = useEditorView({
		value,
		state,
		fields,
		extensions: setup,
		autoFocus,
		onChange,
		onMount,
		onFilled: (editor) => foldAtDepth(editor, depth),
	});
	useEffect(() => {
		if (view.current) foldAtDepth(view.current, depth);
	}, [view, depth]);

	return (
		<Box
			ref={element}
			className={clsx(classes.editor, className)}
			fz={Math.floor((TEXT_SIZE * scale) / 100)}
			{...box}
		/>
	);
}
