import { Badge, Paper, Table, Text } from "@mantine/core";
import type { RrdQueryView } from "~/rrflow/session";
import { formatCount } from "~/shared/lib/format";
import { plural } from "~/shared/util/text/helpers";

/** Every access path the engine considered, the chosen first, each with its reason. */
export function PlanCandidates({ result }: { result: RrdQueryView }) {
	const { candidates } = result.plan;
	const chosen = candidates.filter((candidate) => candidate.selected);
	const rejected = candidates.filter((candidate) => !candidate.selected);
	if (candidates.length === 0) {
		return (
			<Paper p="md">
				<Text c="slate">
					The engine listed zero candidate access paths in the plan for this query.
				</Text>
			</Paper>
		);
	}
	return (
		<Paper p="md">
			<Text
				fw={650}
				mb="xs"
			>
				{chosen.length === 0
					? "The engine marked none of its candidates as chosen."
					: `The engine chose ${chosen.map((candidate) => candidate.name).join(", ")} and rejected ${formatCount(rejected.length)} other ${plural(rejected.length, "path")}.`}
			</Text>
			<Table fz="sm">
				<Table.Thead>
					<Table.Tr>
						<Table.Th>Access path</Table.Th>
						<Table.Th>Decision</Table.Th>
						<Table.Th>Answer</Table.Th>
						<Table.Th>The engine's reason</Table.Th>
					</Table.Tr>
				</Table.Thead>
				<Table.Tbody>
					{[...chosen, ...rejected].map((candidate) => (
						<Table.Tr key={candidate.name}>
							<Table.Td ff="monospace">{candidate.name}</Table.Td>
							<Table.Td>
								<Badge
									variant={candidate.selected ? "filled" : "light"}
									color={candidate.selected ? "green" : "gray"}
								>
									{candidate.selected ? "chosen" : "rejected"}
								</Badge>
							</Table.Td>
							<Table.Td>{candidate.exact ? "exact" : "approximate"}</Table.Td>
							<Table.Td>{candidate.reason}</Table.Td>
						</Table.Tr>
					))}
				</Table.Tbody>
			</Table>
		</Paper>
	);
}
