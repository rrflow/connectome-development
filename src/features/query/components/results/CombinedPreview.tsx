import { Box, Stack, Text } from "@mantine/core";
import { useMemo } from "react";
import { CodeEditor } from "~/components/CodeEditor";
import { rrflowql } from "~/editor/rrflowql";
import { useInspector } from "~/providers/Inspector";
import { referenceLinks } from "../../services/reference-links";
import type { QueryRun } from "../../state/results";
import { type PreviewProps, programDescription, rowCount, runJson } from "./preview";
import classes from "./ResultPane.module.scss";

/** One line per query, read as a note: `-------- Query 2 (4 rows, 1.2 ms) --------`. */
function header(index: number, run: QueryRun, empty: boolean): string {
	const program = programDescription(run);
	const detail = program
		? `${program}, ${run.roundTripMs.toFixed(1)} ms`
		: run.result
			? `${rowCount(run)} ${rowCount(run) === 1 ? "row" : "rows"}, ${run.roundTripMs.toFixed(1)} ms`
			: "refused";
	const what = program ? "Program" : "Query";
	return `-------- ${what} ${index + 1} (${detail})${empty ? " no rows" : ""} --------`;
}

/** A query that ran and returned no rows. */
const empty = (run: QueryRun) => run.result !== null && rowCount(run) === 0;

/**
 * Every query's rows in one list, each under its own header. A query that
 * returned no rows is shown, hidden, or reduced to its header, as the tab's
 * "Empty results" choice says.
 */
export function CombinedPreview({ runs, tab }: PreviewProps) {
	const mode = tab.emptyResultMode;
	const hidden = mode === "hide" ? runs.filter(empty).length : 0;

	const contents = useMemo(
		() =>
			runs
				.flatMap((run, index) => {
					if (empty(run) && mode === "hide") return [];
					if (empty(run) && mode === "collapse") return [header(index, run, true)];
					return [`${header(index, run, false)}\n\n${runJson(run)}`];
				})
				.join("\n\n"),
		[runs, mode],
	);

	const extensions = useMemo(
		() => [rrflowql({ script: true }), referenceLinks(useInspector.getState().inspect)],
		[],
	);

	return (
		<Stack
			gap="sm"
			className={classes.combinedStack}
		>
			{hidden > 0 && (
				<Box px="sm">
					<Text
						size="sm"
						c="dimmed"
					>
						{hidden} {hidden === 1 ? "query" : "queries"} returned no rows and{" "}
						{hidden === 1 ? "is" : "are"} hidden (change under Empty results)
					</Text>
				</Box>
			)}
			<CodeEditor
				value={contents}
				readOnly
				extensions={extensions}
				className={classes.combinedEditor}
			/>
		</Stack>
	);
}
