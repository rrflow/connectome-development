import {
	Alert,
	Badge,
	Button,
	Code,
	CopyButton,
	Group,
	HoverCard,
	Paper,
	SegmentedControl,
	Select,
	SimpleGrid,
	Stack,
	Table,
	Text,
} from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import type { RrdSessionClient } from "~/rrflow/session";
import { GraphCanvas } from "~/shared/ui/graph/GraphCanvas";
import type { ColorGroup } from "~/shared/ui/graph/groups";
import {
	neighbourhood,
	propertyRows,
	type SchemaTable,
	schemaGraph,
	shapesOf,
	tableDefinition,
} from "./schema-graph";

/** Fills the pane under the project bar and this view's own controls. */
const CANVAS_HEIGHT = "clamp(320px, calc(100dvh - 360px), 900px)";

/** One color per model family, so a reader tells records, relations and events apart. */
const FAMILY_PALETTE: Record<string, { label: string; palette: string | null }> = {
	record: { label: "Records", palette: "violet" },
	relation: { label: "Relations", palette: "orange" },
	event: { label: "Events", palette: "teal" },
	vector: { label: "Vectors", palette: "cyan" },
	series: { label: "Time series", palette: "yellow" },
	geo: { label: "Geo", palette: "green" },
	object: { label: "Objects", palette: "grape" },
	undeclared: { label: "Named, not declared", palette: "red" },
};

const FAMILY_OF: Record<string, string> = {
	document: "record",
	relational: "record",
	graph_node: "record",
	key_value: "record",
	reasoning_claim: "record",
	reasoning_record: "record",
	lifecycle_record: "record",
	graph_relation: "relation",
	event: "event",
	reasoning_event: "event",
	lifecycle_event: "event",
	vector: "vector",
	time_series: "series",
	geo: "geo",
	object: "object",
	undeclared: "undeclared",
};

type Scope = "all" | "near";

/**
 * The project's schema as a diagram: every table a node, relations and event
 * subjects as links, from RRD's live schema read. Selecting a table shows its
 * full definition. This view reads only; changing the schema is owed (see
 * `docs/inherited-capability-parity.json`, area `designer-schema`).
 */
export function SchemaDiagram({
	client,
	sessionKey,
}: {
	client: RrdSessionClient;
	sessionKey: string;
}) {
	const schema = useQuery({
		queryKey: ["rrd-schema", sessionKey],
		queryFn: () => client.schema(),
		retry: false,
	});
	const [selected, setSelected] = useState<string | null>(null);
	const [scope, setScope] = useState<Scope>("all");
	const tables = useMemo(() => schema.data?.tables ?? [], [schema.data]);
	const graph = useMemo(() => schemaGraph(tables), [tables]);
	const shown = useMemo(() => {
		if (scope === "all" || !selected) return graph;
		const keep = neighbourhood(graph, selected, 1);
		return {
			...graph,
			nodes: graph.nodes.filter((node) => keep.has(node.id)),
			edges: graph.edges.filter((edge) => keep.has(edge.from) && keep.has(edge.to)),
		};
	}, [graph, scope, selected]);
	const { groupOf, groups } = useMemo(() => {
		const groupOf = new Map<string, string>();
		const totals = new Map<string, number>();
		for (const node of graph.nodes) {
			const family = FAMILY_OF[node.model] ?? "record";
			groupOf.set(node.id, family);
			totals.set(family, (totals.get(family) ?? 0) + 1);
		}
		const groups: ColorGroup[] = [...totals].map(([id, total]) => ({
			id,
			label: FAMILY_PALETTE[id]?.label ?? id,
			palette: FAMILY_PALETTE[id]?.palette ?? null,
			total,
		}));
		return { groupOf, groups };
	}, [graph]);
	const nodeOf = useMemo(() => new Map(graph.nodes.map((node) => [node.id, node])), [graph]);
	const table = tables.find((entry) => entry.name === selected);

	if (schema.isError) {
		return (
			<Alert
				color="red"
				title="The schema could not be read"
			>
				{schema.error.message}
			</Alert>
		);
	}
	if (schema.isLoading || !schema.data) return <Text>Reading the schema...</Text>;
	if (tables.length === 0) {
		return (
			<Alert title="No tables yet">
				This project has no schema installed. A schema is written with a{" "}
				<Code>MUTATE $schema</Code> statement in an rrflowQL transaction; the diagram draws
				it once it commits.
			</Alert>
		);
	}

	return (
		<Stack>
			<Group justify="space-between">
				<Group gap="xs">
					<Badge variant="light">
						Schema revision {schema.data.schema_revision ?? "-"}
					</Badge>
					<Badge variant="light">{tables.length} tables</Badge>
					<Badge variant="light">{graph.edges.length} links</Badge>
					{graph.warnings.length > 0 && (
						<HoverCard>
							<HoverCard.Target>
								<Badge color="red">{graph.warnings.length} warnings</Badge>
							</HoverCard.Target>
							<HoverCard.Dropdown>
								<Stack gap={4}>
									{graph.warnings.map((warning) => (
										<Text
											key={`${warning.table}:${warning.message}`}
											fz="sm"
										>
											{warning.table}: {warning.message}
										</Text>
									))}
								</Stack>
							</HoverCard.Dropdown>
						</HoverCard>
					)}
				</Group>
				<Group gap="xs">
					<Select
						searchable
						clearable
						placeholder="Find a table"
						data={graph.nodes.map((node) => node.id)}
						value={selected}
						onChange={setSelected}
					/>
					<SegmentedControl
						value={scope}
						onChange={(value) => setScope(value as Scope)}
						data={[
							{ value: "all", label: "Whole schema" },
							{ value: "near", label: "Selected and linked" },
						]}
					/>
					<Button
						variant="light"
						loading={schema.isFetching}
						onClick={() => schema.refetch()}
					>
						Refresh
					</Button>
				</Group>
			</Group>
			{schema.data.truncated && (
				<Alert color="yellow">
					The engine's schema read returned the first 256 tables only, so this diagram is
					not the whole schema.
				</Alert>
			)}
			<SimpleGrid cols={{ base: 1, lg: 2 }}>
				<Paper
					withBorder
					h={CANVAS_HEIGHT}
				>
					<GraphCanvas
						snapshotName="Schema"
						h="100%"
						nodes={shown.nodes.map((node) => ({ id: node.id, label: node.label }))}
						edges={shown.edges}
						directed
						curved
						groupOf={groupOf}
						groups={groups}
						legendTitle="Color: Model"
						selected={selected}
						dimUnselected={scope === "all"}
						layoutKey={`schema:${schema.data.known_at_cursor}:${scope}:${scope === "near" ? selected : ""}`}
						onSelect={setSelected}
						hint="Arrows run from where a relation starts to where it ends · click a table to read it"
						renderHover={(id) => {
							const node = nodeOf.get(id);
							return (
								<Stack gap={4}>
									<Text
										fw={700}
										c="bright"
									>
										{id}
									</Text>
									<Text fz="xs">
										{node?.model === "undeclared"
											? "Named by a relation or event; no table declares it"
											: `${node?.model.replaceAll("_", " ")} · ${node?.mode}`}
									</Text>
								</Stack>
							);
						}}
					/>
				</Paper>
				<TableDetail
					table={table}
					name={selected}
					warnings={graph.warnings.filter((warning) => warning.table === selected)}
				/>
			</SimpleGrid>
		</Stack>
	);
}

function TableDetail({
	table,
	name,
	warnings,
}: {
	table: SchemaTable | undefined;
	name: string | null;
	warnings: { message: string }[];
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
			</Paper>
		);
	}
	const shapes = shapesOf(table);
	const rows = propertyRows(table);
	const definition = JSON.stringify(tableDefinition(table), null, 2);
	return (
		<Paper
			withBorder
			p="md"
		>
			<Stack gap="sm">
				<Group justify="space-between">
					<Text fw={700}>{table.name}</Text>
					<Group gap="xs">
						<Badge variant="light">{table.model.replaceAll("_", " ")}</Badge>
						<Badge variant="light">{table.mode}</Badge>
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
