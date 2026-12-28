import { EditorState, type Extension, Prec } from "@codemirror/state";
import { EditorView, placeholder as hint, keymap } from "@codemirror/view";
import { InputBase, type InputBaseProps } from "@mantine/core";
import clsx from "clsx";
import { useMemo } from "react";
import { useTheme } from "~/config/useColorScheme";
import { useSetting } from "~/config/useSetting";
import { ACCEPT_WITH_TAB, SMALL_EDITOR } from "~/editor/core/setup";
import { editorColors } from "~/editor/core/theme";
import { rrflowql } from "~/editor/rrflowql/codemirror/language";
import { useStable } from "~/shared/hooks/useStable";
import classes from "./editor.module.scss";
import { useEditorView } from "./useEditorView";

const RRFLOWQL = rrflowql();

export interface CodeInputProps extends Omit<InputBaseProps, "onChange"> {
	value: string;
	onChange: (value: string) => void;
	/** Enter in a field of one line. */
	onSubmit?: () => void;
	/** Its smallest height, in pixels. */
	height?: number;
	placeholder?: string;
	autoFocus?: boolean;
	readOnly?: boolean;
	/** The language; rrflowQL when none is given. Keep it stable between renders. */
	extensions?: Extension;
}

/** A form's field that holds code. */
export function CodeInput(props: CodeInputProps) {
	const { value, onChange, onSubmit, autoFocus, ...own } = props;
	const { height, placeholder, readOnly, extensions, className, ...input } = own;
	const { disabled, multiline, label } = input;
	const colorScheme = useTheme();
	const [syntaxTheme] = useSetting("appearance", "syntaxTheme");
	const submit = useStable(() => {
		onSubmit?.();
		return true;
	});

	const setup = useMemo(
		() => [
			Prec.highest(keymap.of([multiline ? ACCEPT_WITH_TAB : { key: "Enter", run: submit }])),
			SMALL_EDITOR,
			extensions ?? RRFLOWQL,
			editorColors(colorScheme, syntaxTheme),
			EditorState.readOnly.of(Boolean(disabled || readOnly)),
			placeholder ? hint(placeholder) : [],
			typeof label === "string"
				? EditorView.contentAttributes.of({ "aria-label": label })
				: [],
		],
		[multiline, extensions, colorScheme, syntaxTheme, disabled, readOnly, placeholder, label],
	);
	const { element } = useEditorView({ value, extensions: setup, autoFocus, onChange });

	return (
		<InputBase
			{...input}
			ref={element}
			component="div"
			multiline
			className={clsx(classes.input, className)}
			__vars={{ "--height": height ? `${height}px` : undefined }}
		/>
	);
}
