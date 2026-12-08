import {
	Alert,
	Badge,
	Button,
	Code,
	Group,
	HoverCard,
	Paper,
	ScrollArea,
	SegmentedControl,
	Select,
	Stack,
	Text,
} from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { TablesPane } from "~/components/TablesPane";
import { tableEntry } from "~/components/TablesPane/entries";
import { useSetting } from "~/hooks/app/config";
import type { RrdSessionClient } from "~/rrflow/session";
import { iconModel } from "~/shared/assets/icons";
import { DESIGNER_HOVER_FOCUS } from "~/shared/config/constants";
import { GraphCanvas } from "~/shared/ui/graph/GraphCanvas";
import type { ColorGroup } from "~/shared/ui/graph/groups";
import { useConfigStore } from "~/shell/stores/config";
import { DiagramPanels } from "./diagram-panels";
import { neighbourhood, schemaGraph } from "./schema-graph";
import { TableDetail } from "./table-detail";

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

/** The hover-focus setting, worded for the diagram's own toolbar. */
const HOVER_CHOICES = DESIGNER_HOVER_FOCUS.map((choice) => ({
	value: choice.value,
	label: `Hover lights: ${choice.label.toLowerCase()}`,
}));

/**
 * The project's schema as a diagram: every table a node, relations and event
 * subjects as links, from RRD's live schema read. Selecting a table shows its
 * full definition. This view reads only; changing the schema is owed (see
 * `docs/inherited-capability-parity.json`, area `designer-schema`).
 */
export function SchemaDiagram({
	connection,
	client,
	sessionKey,
	onDesign,
}: {
	/** The saved connection, which keeps whether the table list shows and its pins. */
	connection: string;
	client: RrdSessionClient;
	sessionKey: string;
	/** Opens the table designer: on a table, on a new table with a name, or on a new table. */
	onDesign?: (table?: string) => void;
}) {
	const schema = useQuery({
		queryKey: ["rrd-schema", sessionKey],
		queryFn: () => client.schema(),
		retry: false,
	});
	const [selected, setSelected] = useState<string | null>(null);
	const [scope, setScope] = useState<Scope>("all");
	const [lineStyle] = useSetting("appearance", "defaultDiagramLineStyle");
	const [linkMode] = useSetting("appearance", "defaultDiagramLinkMode");
	const [hoverFocus, setHoverFocus] = useSetting("appearance", "defaultDiagramHoverFocus");
	const project = useConfigStore((state) =>
		state.connections.find((entry) => entry.id === connection),
	);
	const showList = project?.designerTableList !== false;
	const setList = (shown: boolean) =>
		useConfigStore.getState().updateConnection({ id: connection, designerTableList: shown });
	const tables = useMemo(() => schema.data?.tables ?? [], [schema.data]);
	const graph = useMemo(() => {
		const whole = schemaGraph(tables);
		if (linkMode === "all") return whole;
		return { ...whole, edges: whole.edges.filter((edge) => edge.role !== "subject") };
	}, [tables, linkMode]);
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
				<Text size="sm">
					This project has no tables. A table is written with an rrflowQL{" "}
					<Code>TABLE</Code> statement, which the table designer builds and the engine
					commits or refuses whole; the diagram draws it once it commits.
				</Text>
				{onDesign && (
					<Button
						mt="sm"
						onClick={() => onDesign()}
					>
						Create a table
					</Button>
				)}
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
					{!showList && (
						<Button
							variant="light"
							onClick={() => setList(true)}
						>
							Show tables
						</Button>
					)}
					<Select
						w={210}
						aria-label="Hovering a table lights"
						data={HOVER_CHOICES}
						value={hoverFocus}
						allowDeselect={false}
						onChange={(value) => value && setHoverFocus(value as typeof hoverFocus)}
					/>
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
			<DiagramPanels
				key={String(showList)}
				height={CANVAS_HEIGHT}
				list={
					showList && (
						<TablesPane
							icon={iconModel}
							tables={graph.nodes.map((node) =>
								tableEntry({
									name: node.id,
									model: node.model,
									mode: node.mode,
								}),
							)}
							pinned={project?.pinnedTables ?? []}
							onTogglePin={(name) =>
								useConfigStore.getState().toggleTablePin(connection, name)
							}
							activeTable={selected ?? undefined}
							emptyText="No tables found"
							onTableSelect={setSelected}
							onClose={() => setList(false)}
							newTable={
								onDesign && {
									label: "Create a table",
									onClick: () => onDesign(),
								}
							}
						/>
					)
				}
				canvas={
					<Paper
						withBorder
						h="100%"
					>
						<GraphCanvas
							snapshotName="Schema"
							h="100%"
							nodes={shown.nodes.map((node) => ({
								id: node.id,
								label: node.label,
							}))}
							edges={shown.edges}
							directed
							curved={lineStyle === "curved"}
							hoverFocus={hoverFocus}
							groupOf={groupOf}
							groups={groups}
							legendTitle="Color: Model"
							selected={selected}
							dimUnselected={scope === "all"}
							layoutKey={`schema:${schema.data.known_at_cursor}:${linkMode}:${scope}:${scope === "near" ? selected : ""}`}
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
				}
				detail={
					<ScrollArea h="100%">
						<TableDetail
							table={table}
							name={selected}
							warnings={graph.warnings.filter(
								(warning) => warning.table === selected,
							)}
							onDesign={onDesign}
						/>
					</ScrollArea>
				}
			/>
		</Stack>
	);
}
