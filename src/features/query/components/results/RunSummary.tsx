import { Badge, Group, Stack, Text } from "@mantine/core";
import { formatCount } from "~/shared/lib/format";
import { plural } from "~/shared/util/text/helpers";
import type { QueryRun } from "../../state/results";

/**
 * What one run returned and what it cost, above its rows: the row count, the
 * truncation flag, the round trip measured here, the engine's own time when it
 * analysed the run, and the query as the engine understood it.
 */
export function RunSummary({ run }: { run: QueryRun }) {
	const { result } = run;
	const elapsed = result?.execution.analysis?.elapsed_micros;
	return (
		<Stack
			gap={4}
			px="sm"
			pb="xs"
		>
			<Group gap="xs">
				{result ? (
					<Badge variant="light">
						{formatCount(result.returned_rows)} {plural(result.returned_rows, "row")}
					</Badge>
				) : (
					<Badge
						color="red"
						variant="light"
					>
						refused
					</Badge>
				)}
				{result?.truncated && (
					<Badge color="orange">truncated: more rows matched than were returned</Badge>
				)}
				<Badge
					variant="light"
					color="slate"
					title="Measured in this window, from sending the query to holding its answer. The engine reports its own time only for EXPLAIN ANALYZE."
				>
					answered in {run.roundTripMs.toFixed(1)} ms round trip
				</Badge>
				{elapsed !== undefined && (
					<Badge
						variant="light"
						color="slate"
						title="The engine's own time for the run, reported because the query asked for EXPLAIN ANALYZE"
					>
						engine {(elapsed / 1000).toFixed(2)} ms
					</Badge>
				)}
			</Group>
			{result && (
				<Text
					ff="monospace"
					fz="xs"
					c="slate"
					truncate
					title="The query as the engine understood it"
				>
					{result.canonical_query}
				</Text>
			)}
		</Stack>
	);
}
