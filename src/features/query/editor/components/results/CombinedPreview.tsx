import { Stack, Text } from "@mantine/core";
import { useMemo } from "react";
import { rrflowql } from "~/editor/rrflowql";
import { CodeEditor } from "~/shared/ui/editor/CodeEditor";
import { useInspector } from "~/shared/ui/inspector/store";
import type { EmptyResultMode } from "~/shell/config/model/queries";
import { referenceLinks } from "../../services/reference-links";
import type { QueryRun } from "../../state/results";
import { type PreviewProps, programDescription, rowCount, runJson } from "./preview";
import classes from "./ResultPane.module.scss";

/** The records a result names open in the inspector. */
const LANGUAGE = [
	rrflowql({ script: true }),
	referenceLinks((reference) => useInspector.getState().inspect(reference)),
];

/** A query that ran and returned no rows. */
const isEmpty = (run: QueryRun) => run.result !== null && rowCount(run) === 0;

/** What a query's header says of it: "4 rows, 1.2 ms", or that it was refused. */
function outcome(run: QueryRun): string {
	const took = `${run.roundTripMs.toFixed(1)} ms`;
	const program = programDescription(run);
	if (program) return `${program}, ${took}`;
	if (!run.result) return "refused";
	const rows = rowCount(run);
	return `${rows} ${rows === 1 ? "row" : "rows"}, ${took}`;
}

/** One query under its own header, written as a note the language colours as one. */
function section(run: QueryRun, number: number, mode: EmptyResultMode): string | undefined {
	const empty = isEmpty(run);
	if (empty && mode === "hide") return undefined;
	const bare = empty && mode === "collapse";
	const title = `${run.program ? "Program" : "Query"} ${number} (${outcome(run)})`;
	const header = `-------- ${title}${bare ? " no rows" : ""} --------`;
	return bare ? header : `${header}\n\n${runJson(run)}`;
}

/**
 * Every query's rows in one list. A query that returned none is shown, hidden,
 * or reduced to its header, as the tab's "Empty results" choice says.
 */
export function CombinedPreview({ runs, tab }: PreviewProps) {
	const mode = tab.emptyResultMode;
	const hidden = mode === "hide" ? runs.filter(isEmpty).length : 0;
	const text = useMemo(
		() =>
			runs
				.map((run, index) => section(run, index + 1, mode))
				.filter((part) => part !== undefined)
				.join("\n\n"),
		[runs, mode],
	);
	return (
		<Stack
			gap="sm"
			className={classes.filled}
		>
			{hidden > 0 && (
				<Text
					px="sm"
					size="sm"
					c="dimmed"
				>
					{hidden === 1
						? "1 query returned no rows and is"
						: `${hidden} queries returned no rows and are`}{" "}
					hidden (change under Empty results)
				</Text>
			)}
			<CodeEditor
				readOnly
				value={text}
				extensions={LANGUAGE}
				className={classes.text}
			/>
		</Stack>
	);
}
