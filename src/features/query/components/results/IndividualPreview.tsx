import { json } from "@codemirror/lang-json";
import { Stack, Text } from "@mantine/core";
import { useMemo } from "react";
import { CodeEditor } from "~/components/CodeEditor";
import { useSetting } from "~/hooks/app/config";
import { useInspector } from "~/providers/Inspector";
import { referenceLinks } from "../../services/reference-links";
import { type PreviewProps, runJson } from "./preview";
import classes from "./ResultPane.module.scss";
import { RunSummary } from "./RunSummary";

/** One query's rows as JSON, with what the run returned and cost above them. */
export function IndividualPreview({ runs, selected }: PreviewProps) {
	const run = runs[selected];
	const [editorScale] = useSetting("appearance", "editorScale");
	const textSize = Math.floor(15 * (editorScale / 100));
	const contents = useMemo(() => (run ? runJson(run) : ""), [run]);
	const extensions = useMemo(() => [json(), referenceLinks(useInspector.getState().inspect)], []);

	if (!run) return null;

	return (
		<Stack
			gap={0}
			className={classes.combinedStack}
		>
			<RunSummary run={run} />
			{run.result || run.program ? (
				<CodeEditor
					value={contents}
					readOnly
					extensions={extensions}
					className={classes.combinedEditor}
				/>
			) : (
				<Text
					pl="md"
					pt="sm"
					fz={textSize}
					c="red"
					ff="mono"
					style={{ whiteSpace: "pre-wrap", userSelect: "text" }}
				>
					{run.refusal?.reason}
				</Text>
			)}
		</Stack>
	);
}
