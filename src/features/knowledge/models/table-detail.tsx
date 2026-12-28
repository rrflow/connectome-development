import {
	Alert,
	Badge,
	Button,
	Code,
	CopyButton,
	Group,
	Paper,
	Stack,
	Table,
	Text,
} from "@mantine/core";
import { QueryIndexList } from "~/features/knowledge/query-index/QueryIndexList";
import type {
	RrdQueryIndexEnsuredView,
	RrdQueryIndexEnsureRequest,
	RrdQueryIndexView,
} from "~/rrflow/session";
import { CodeBlock } from "~/shared/ui/code/CodeBlock";
import { draftFromTable, tableStatement } from "../designer/program";
import { propertyRows, type SchemaTable, shapesOf, tableDefinition } from "./schema-graph";

/** The selected table's definition beside the schema diagram, with a way into the designer. */
export function TableDetail({
	table,
	name,
	warnings,
	indexes,
	indexRefusal,
	onAddIndex,
	onDesign,
}: {
	table: SchemaTable | undefined;
	name: string | null;
	warnings: { message: string }[];
	/** The engine's query indexes from its storage read; undefined while it loads. */
	indexes?: RrdQueryIndexView[];
	/** Why the storage read failed, when it did. */
	indexRefusal?: string | null;
	/** Defines a query index over the table. */
	onAddIndex?: (request: RrdQueryIndexEnsureRequest) => Promise<RrdQueryIndexEnsuredView>;
	/** Opens the table designer on this table, or on a new table with this name. */
	onDesign?: (table: string) => void;
}) {
	if (!name) {
		return (
			<Paper
				withBorder
				p="md"
			>
				<Text c="slate">Select a table to read its definition.</Text>
			</Paper>
		);
	}
	if (!table) {
		return (
			<Paper
				withBorder
				p="md"
			>
				<Text fw={700}>{name}</Text>
				<Text>
					A relation or event names this kind, but no table declares it. Writes that reach
					it are refused until a table for it is added to the schema.
				</Text>
				{onDesign && (
					<Button
						mt="sm"
						size="xs"
						variant="light"
						onClick={() => onDesign(name)}
					>
						Create table {name}
					</Button>
				)}
			</Paper>
		);
	}
	const shapes = shapesOf(table);
	const rows = propertyRows(table);
	const definition = JSON.stringify(tableDefinition(table), null, 2);
	const restated = draftFromTable(table);
	return (
		<Paper
			withBorder
			p="md"
		>
			<Stack gap="sm">
				<Group justify="space-between">
					<Text fw={700}>{table.name}</Text>
					<Group gap="xs">
						{onDesign && (
							<Button
								size="compact-xs"
								variant="light"
								onClick={() => onDesign(table.name)}
							>
								Open in designer
							</Button>
						)}
						<Badge variant="light">{table.model.replaceAll("_", " ")}</Badge>
						<Badge variant="light">{table.mode}</Badge>
						<Badge variant="outline">domain: {table.domain}</Badge>
						{table.tags.map((tag) => (
							<Badge
								key={`${tag.category}:${tag.tag}`}
								variant="outline"
							>
								{tag.category}: {tag.tag}
							</Badge>
						))}
						{table.additional_properties && (
							<Badge variant="light">open: extra properties allowed</Badge>
						)}
					</Group>
				</Group>
				{warnings.map((warning) => (
					<Alert
						key={warning.message}
						color="red"
					>
						{warning.message}
					</Alert>
				))}
				{shapes.relation && (
					<Text size="sm">
						From {(shapes.relation.from ?? []).join(", ") || "(none)"} to{" "}
						{(shapes.relation.to ?? []).join(", ") || "(none)"}
						{shapes.relation.unique_pair ? "; one per pair" : ""}
						{shapes.relation.max_outgoing !== undefined
							? `; at most ${shapes.relation.max_outgoing} out`
							: ""}
						{shapes.relation.max_incoming !== undefined
							? `; at most ${shapes.relation.max_incoming} in`
							: ""}
						{shapes.relation.on_delete_from
							? `; when the start retires: ${shapes.relation.on_delete_from}`
							: ""}
						{shapes.relation.on_delete_to
							? `; when the end retires: ${shapes.relation.on_delete_to}`
							: ""}
					</Text>
				)}
				{shapes.event && (
					<Text size="sm">
						About {(shapes.event.subject_types ?? []).join(", ") || "any kind"}
						{shapes.event.subject_required ? "; a subject is required" : ""}
					</Text>
				)}
				{rows.length === 0 ? (
					<Text c="slate">No declared properties.</Text>
				) : (
					<Table
						striped
						withTableBorder
					>
						<Table.Thead>
							<Table.Tr>
								<Table.Th>Property</Table.Th>
								<Table.Th>Type</Table.Th>
								<Table.Th>Required</Table.Th>
								<Table.Th>Unique</Table.Th>
								<Table.Th>Declared in</Table.Th>
							</Table.Tr>
						</Table.Thead>
						<Table.Tbody>
							{rows.map((row) => (
								<Table.Tr key={`${row.source}:${row.name}`}>
									<Table.Td>{row.name}</Table.Td>
									<Table.Td>{row.value_type}</Table.Td>
									<Table.Td>{row.required ? "yes" : "no"}</Table.Td>
									<Table.Td>{row.unique ? "yes" : "no"}</Table.Td>
									<Table.Td>{row.source}</Table.Td>
								</Table.Tr>
							))}
						</Table.Tbody>
					</Table>
				)}
				<QueryIndexList
					table={table}
					indexes={indexes}
					refusal={indexRefusal}
					onAdd={onAddIndex}
				/>
				{restated.draft ? (
					<CodeBlock
						title="As an rrflowQL statement"
						lang="rrflowql"
						value={tableStatement(restated.draft)}
					/>
				) : (
					<Text
						size="sm"
						c="slate"
					>
						No rrflowQL TABLE statement can state this table:{" "}
						{restated.unsupported.join("; ")}.
					</Text>
				)}
				<details>
					<summary>Definition</summary>
					<Group justify="flex-end">
						<CopyButton value={definition}>
							{({ copied, copy }) => (
								<Button
									size="xs"
									variant="subtle"
									onClick={copy}
								>
									{copied ? "Copied" : "Copy definition"}
								</Button>
							)}
						</CopyButton>
					</Group>
					<Code block>{definition}</Code>
				</details>
			</Stack>
		</Paper>
	);
}
