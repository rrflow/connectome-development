import { Paper, SimpleGrid, Text } from "@mantine/core";
import type { RrdQueryAnalysisView } from "~/rrflow/session";
import { formatCount, formatSize } from "~/shared/lib/format";
import { Stat } from "~/shared/ui/Stat";

/** The engine's physical account of the run, given when the query asked for EXPLAIN ANALYZE. */
export function PlanAnalysis({ analysis }: { analysis: RrdQueryAnalysisView }) {
	const stats: [string, string][] = [
		["Execution engine", analysis.engine],
		["Elapsed", `${formatCount(analysis.elapsed_micros)} µs`],
		["Provider scans", formatCount(analysis.provider_scans)],
		["Physical operators", formatCount(analysis.physical_operators)],
		["Input rows", formatCount(analysis.input_rows)],
		["Input batches", formatCount(analysis.input_batches)],
		["Input memory", formatSize(analysis.input_memory_bytes)],
		["Output batches", formatCount(analysis.output_batches)],
		["Peak memory", formatSize(analysis.peak_memory_bytes)],
		["Projection pushdown", analysis.projection_pushdown],
		["Filter pushdown", analysis.filter_pushdown],
		["Limit pushdown", analysis.limit_pushdown],
		["Spills", formatCount(analysis.spill_count)],
		["Spilled rows", formatCount(analysis.spilled_rows)],
		["Spilled", formatSize(analysis.spilled_bytes)],
	];
	return (
		<Paper p="md">
			<Text
				fw={650}
				mb="sm"
			>
				The engine's analysis of this run
			</Text>
			<SimpleGrid cols={{ base: 2, md: 3, xl: 5 }}>
				{stats.map(([label, value]) => (
					<Stat
						key={label}
						label={label}
						value={value}
						title={value}
					/>
				))}
			</SimpleGrid>
		</Paper>
	);
}
