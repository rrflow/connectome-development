import { Box, ScrollArea, Text } from "@mantine/core";
import type { PreviewProps } from "../results/preview";
import { RunSummary } from "../results/RunSummary";
import { PlanAnswer } from "./PlanAnswer";

/** How the engine chose to answer the selected query, and what that cost. */
export function PlanPreview({ runs, selected }: PreviewProps) {
	const run = runs[selected];
	if (!run) return null;
	return (
		<ScrollArea
			h="100%"
			type="auto"
		>
			<RunSummary run={run} />
			{run.result ? (
				<Box px="sm">
					<PlanAnswer result={run.result} />
				</Box>
			) : (
				<Text
					pl="md"
					c="red"
					ff="mono"
					style={{ whiteSpace: "pre-wrap" }}
				>
					{run.refusal?.reason}
				</Text>
			)}
		</ScrollArea>
	);
}
