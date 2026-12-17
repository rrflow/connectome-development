import { json } from "@codemirror/lang-json";
import { Stack, Text } from "@mantine/core";
import { useMemo } from "react";
import { CodeEditor } from "~/shared/ui/editor/CodeEditor";
import { useInspector } from "~/shared/ui/inspector/store";
import { referenceLinks } from "../../services/reference-links";
import { type PreviewProps, runJson } from "./preview";
import classes from "./ResultPane.module.scss";
import { RunSummary } from "./RunSummary";

const LANGUAGE = [
	json(),
	referenceLinks((reference) => useInspector.getState().inspect(reference)),
];

/** One query's rows as JSON, with what the run returned and cost above them. */
export function IndividualPreview({ runs, selected }: PreviewProps) {
	const run = runs[selected];
	const text = useMemo(() => (run ? runJson(run) : ""), [run]);
	if (!run) return null;
	return (
		<Stack
			gap={0}
			className={classes.filled}
		>
			<RunSummary run={run} />
			{run.refusal ? (
				<Text
					pl="md"
					pt="sm"
					c="red"
					ff="monospace"
					style={{ whiteSpace: "pre-wrap", userSelect: "text" }}
				>
					{run.refusal.reason}
				</Text>
			) : (
				<CodeEditor
					readOnly
					value={text}
					extensions={LANGUAGE}
					className={classes.text}
				/>
			)}
		</Stack>
	);
}
