import { EditorView } from "@codemirror/view";
import {
	ActionIcon,
	type ActionIconProps,
	Box,
	Group,
	Paper,
	type PaperProps,
	Text,
} from "@mantine/core";
import { useClipboard } from "@mantine/hooks";
import clsx from "clsx";
import { useMemo } from "react";
import { iconCheck, iconCopy } from "~/shared/assets/icons";
import { CodeEditor } from "~/shared/ui/editor/CodeEditor";
import { Icon } from "~/shared/ui/icon/Icon";
import classes from "./code-block.module.scss";
import { useLanguageExtension } from "./useLanguageExtension";

export interface CodeBlockProps extends Omit<PaperProps, "children" | "styles"> {
	/** The code to display. */
	value: string;
	/**
	 * rrflowQL, JSON and the languages in `./languages` are highlighted; any
	 * other name is shown as plain text.
	 */
	lang?: string;
	title?: string;
	withLineNumbers?: boolean;
	copyCodeProps?: ActionIconProps;
}

/**
 * A read-only, highlighted block of code with a copy button, built on the
 * same CodeMirror setup as the editors so it reads the same.
 */
export function CodeBlock({
	value,
	lang,
	title,
	withLineNumbers,
	copyCodeProps,
	className,
	...other
}: CodeBlockProps) {
	const clipboard = useClipboard({ timeout: 1200 });
	const language = useLanguageExtension(lang);

	const extensions = useMemo(
		() => [...language, EditorView.lineWrapping, EditorView.editable.of(false)],
		[language],
	);

	return (
		<Paper
			className={clsx(classes.root, className)}
			p={0}
			{...other}
		>
			{title && (
				<Group
					className={classes.header}
					px="sm"
					py={6}
				>
					<Text
						fz="xs"
						fw={600}
						c="bright"
					>
						{title}
					</Text>
				</Group>
			)}
			<Box className={classes.body}>
				<CodeEditor
					className={classes.editor}
					value={value}
					extensions={extensions}
					lineNumbers={withLineNumbers}
					readOnly
				/>
				<ActionIcon
					className={classes.copy}
					variant="subtle"
					color="obsidian"
					size="sm"
					aria-label={clipboard.copied ? "Copied" : "Copy code"}
					onClick={() => clipboard.copy(value)}
					{...copyCodeProps}
				>
					<Icon
						path={clipboard.copied ? iconCheck : iconCopy}
						size="sm"
					/>
				</ActionIcon>
			</Box>
		</Paper>
	);
}
