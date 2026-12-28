import { Button, Group, Stack, Table, Text } from "@mantine/core";
import { useState } from "react";
import { AddQueryIndex } from "~/features/knowledge/query-index/AddQueryIndex";
import { tableIndexes } from "~/rrflow/client/query-indexes";
import { rowSource } from "~/rrflow/client/row-query";
import type {
	RrdQueryIndexEnsuredView,
	RrdQueryIndexEnsureRequest,
	RrdQueryIndexView,
	RrdSchemaView,
} from "~/rrflow/session";

export interface QueryIndexListProps {
	table: RrdSchemaView["tables"][number];
	/** The engine's query indexes from its storage read; undefined while it loads. */
	indexes: RrdQueryIndexView[] | undefined;
	/** Why the storage read failed, when it did. */
	refusal?: string | null;
	/** Defines a new index; without it the list only reads. */
	onAdd?: (request: RrdQueryIndexEnsureRequest) => Promise<RrdQueryIndexEnsuredView>;
}

/**
 * The query indexes the engine holds over one table, as part of the table's
 * definition: what each covers, its kind, its build state and its rows. The
 * full definition query shows on hover.
 */
export function QueryIndexList({ table, indexes, refusal, onAdd }: QueryIndexListProps) {
	const source = rowSource(table.model);
	const defined = source && indexes ? tableIndexes(indexes, source, table.name) : [];
	const [adding, setAdding] = useState(false);
	return (
		<Stack gap="xs">
			<Group justify="space-between">
				<Text fw={600}>Query indexes</Text>
				{onAdd && source && !adding && (
					<Button
						size="xs"
						variant="light"
						onClick={() => setAdding(true)}
					>
						Add index
					</Button>
				)}
			</Group>
			{onAdd && source && adding && (
				<AddQueryIndex
					key={table.name}
					table={table}
					family={source}
					onAdd={onAdd}
					onClose={() => setAdding(false)}
				/>
			)}
			{refusal ? (
				<Text
					size="sm"
					c="red"
				>
					The engine's index list could not be read: {refusal}
				</Text>
			) : !source ? (
				<Text
					size="sm"
					c="slate"
				>
					A {table.model.replaceAll("_", " ")} table is not read through rrflowQL rows, so
					no query index can be defined over it.
				</Text>
			) : !indexes ? (
				<Text size="sm">Reading the engine's indexes...</Text>
			) : defined.length === 0 ? (
				<Text
					size="sm"
					c="slate"
				>
					No query index is defined over {source}:{table.name}.
				</Text>
			) : (
				<Table
					striped
					withTableBorder
				>
					<Table.Thead>
						<Table.Tr>
							<Table.Th>Index</Table.Th>
							<Table.Th>Kind</Table.Th>
							<Table.Th>Covers</Table.Th>
							<Table.Th>State</Table.Th>
							<Table.Th>Rows</Table.Th>
						</Table.Tr>
					</Table.Thead>
					<Table.Tbody>
						{defined.map((index) => (
							<Table.Tr
								key={index.id}
								title={index.definition}
							>
								<Table.Td>{index.id}</Table.Td>
								<Table.Td>{index.kind.replaceAll("_", " ")}</Table.Td>
								<Table.Td>
									{index.fields.length === 0
										? "every row (count)"
										: index.fields.join(", ")}
									{index.where ? ` where ${index.where}` : ""}
								</Table.Td>
								<Table.Td>
									{index.state} (generation {index.generation})
								</Table.Td>
								<Table.Td>{index.rows ?? "-"}</Table.Td>
							</Table.Tr>
						))}
					</Table.Tbody>
				</Table>
			)}
		</Stack>
	);
}
