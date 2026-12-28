import { Paper, Table, Text } from "@mantine/core";
import type { RrdQueryView } from "~/rrflow/session";
import { formatCount, formatSize } from "~/shared/lib/format";

/** What running the plan read, path by path, against the read budget. */
export function PlanReadPaths({ result }: { result: RrdQueryView }) {
	const evidence = result.execution.read_evidence;
	const proof =
		evidence.stamp_validation_change_reads > 0 || evidence.stamp_validation_proof_nodes > 0
			? ` (${formatCount(evidence.stamp_validation_change_reads)} change reads, ${formatCount(evidence.stamp_validation_proof_nodes)} proof nodes)`
			: "";
	return (
		<Paper p="md">
			<Text
				fw={650}
				mb="xs"
			>
				What the engine read from storage
			</Text>
			<Text
				fz="sm"
				c="slate"
				mb="sm"
			>
				{formatCount(evidence.keys_examined)} of a budget of{" "}
				{formatCount(evidence.key_budget)} storage keys examined;{" "}
				{formatCount(evidence.values_decoded)} values decoded (
				{formatSize(evidence.decoded_bytes)}). Read point checked by{" "}
				{evidence.stamp_validation_method}
				{proof}.
			</Text>
			{evidence.paths.length === 0 ? (
				<Text c="slate">The engine attributed these reads to zero storage paths.</Text>
			) : (
				<Table fz="sm">
					<Table.Thead>
						<Table.Tr>
							<Table.Th>Storage path</Table.Th>
							<Table.Th>Point reads</Table.Th>
							<Table.Th>Range scans</Table.Th>
							<Table.Th>Keys examined</Table.Th>
							<Table.Th>Values decoded</Table.Th>
							<Table.Th>Decoded</Table.Th>
						</Table.Tr>
					</Table.Thead>
					<Table.Tbody>
						{evidence.paths.map((path) => (
							<Table.Tr key={path.path}>
								<Table.Td ff="monospace">{path.path}</Table.Td>
								<Table.Td>{formatCount(path.point_reads)}</Table.Td>
								<Table.Td>{formatCount(path.range_scans)}</Table.Td>
								<Table.Td>{formatCount(path.keys_examined)}</Table.Td>
								<Table.Td>{formatCount(path.values_decoded)}</Table.Td>
								<Table.Td>{formatSize(path.decoded_bytes)}</Table.Td>
							</Table.Tr>
						))}
					</Table.Tbody>
				</Table>
			)}
		</Paper>
	);
}
