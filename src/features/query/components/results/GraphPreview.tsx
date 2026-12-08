import { Center, Divider, Group, Stack, Text } from "@mantine/core";
import { useEffect, useMemo, useState } from "react";
import { Icon } from "~/components/Icon";
import { useStable } from "~/hooks/state/stable";
import { useInspector } from "~/providers/Inspector";
import { parseReference } from "~/rrflow/client/references";
import { describeRrdError } from "~/rrflow/runtime";
import type { RrdQueryRowView } from "~/rrflow/session";
import { iconRelation } from "~/shared/assets/icons";
import { GraphCanvas } from "~/shared/ui/graph/GraphCanvas";
import { grouping } from "~/shared/ui/graph/groups";
import { showErrorNotification } from "~/shared/util/text/helpers";
import { useConfigStore } from "~/shell/stores/config";
import { useQueryWorkspace, useWorkspaceConnection } from "../../hooks/useQueryWorkspace";
import { useToggleList } from "../../hooks/useToggleList";
import {
	connectingQueries,
	expansionQueries,
	resultGraph,
	rowsBetween,
} from "../../services/graph";
import { openGraphLabelEditorModal } from "../GraphLabelsModal";
import { type ExpandDirection, GraphSidebar } from "./GraphSidebar";
import { type PreviewProps, runNote } from "./preview";
import { RunSummary } from "./RunSummary";

const NO_LABELS: Record<string, string[]> = {};

/**
 * One query's records and the relations between them, drawn on the shared
 * graph canvas. A record can be inspected, expanded one step along a relation,
 * or hidden; Reset returns to what the query returned.
 */
export function GraphPreview({ runs, selected }: PreviewProps) {
	const { client, connection, schema } = useQueryWorkspace();
	const run = runs[selected];
	const labels = useWorkspaceConnection((c) => c?.graphLabels ?? NO_LABELS);
	const showStray = useWorkspaceConnection((c) => c?.graphShowStray ?? false);
	const straightEdges = useWorkspaceConnection((c) => c?.graphStraightEdges ?? false);
	const [extra, setExtra] = useState<RrdQueryRowView[]>([]);
	const [hiddenKinds, toggleKind, setHiddenKinds] = useToggleList<string>();
	const [hiddenRelations, toggleRelation, setHiddenRelations] = useToggleList<string>();
	const [hiddenNodes, setHiddenNodes] = useState<Set<string>>(new Set());
	const [chosen, setChosen] = useState<string | null>(null);
	const [expanding, setExpanding] = useState(false);

	const reset = useStable(() => {
		setExtra([]);
		setHiddenKinds([]);
		setHiddenRelations([]);
		setHiddenNodes(new Set());
		setChosen(null);
	});
	// biome-ignore lint/correctness/useExhaustiveDependencies: a new run starts from what it returned
	useEffect(() => reset(), [run]);

	const [connecting, setConnecting] = useState<RrdQueryRowView[]>([]);
	const [wiring, setWiring] = useState(false);
	const relations = useMemo(
		() =>
			(schema?.tables ?? [])
				.filter((table) => table.model === "graph_relation")
				.map((table) => table.name),
		[schema],
	);

	// The relations between the records this run returned, read once per relation kind.
	useEffect(() => {
		setConnecting([]);
		const rows = run?.result?.rows ?? [];
		const records = new Set(resultGraph(rows).view.nodes.map((node) => node.id));
		if (!client || records.size === 0 || relations.length === 0) return;
		let cancelled = false;
		setWiring(true);
		Promise.all(connectingQueries(relations).map((query) => client.query(query)))
			.then((reads) => {
				if (!cancelled)
					setConnecting(
						rowsBetween(
							reads.flatMap((read) => read.rows),
							records,
						),
					);
			})
			.catch(() => undefined)
			.finally(() => {
				if (!cancelled) setWiring(false);
			});
		return () => {
			cancelled = true;
		};
	}, [run, client, relations]);

	const graph = useMemo(
		() => resultGraph([...(run?.result?.rows ?? []), ...connecting, ...extra], labels),
		[run, connecting, extra, labels],
	);
	const { groupOf, groups } = useMemo(() => grouping(graph.view, "kind"), [graph]);
	const shown = useMemo(() => {
		const nodes = graph.view.nodes.filter(
			(node) =>
				!hiddenKinds.includes(node.kind) &&
				!hiddenNodes.has(node.id) &&
				(showStray || !graph.stray.has(node.id)),
		);
		const ids = new Set(nodes.map((node) => node.id));
		const edges = graph.view.edges.filter(
			(edge) =>
				ids.has(edge.from) && ids.has(edge.to) && !hiddenRelations.includes(edge.kind),
		);
		return { nodes, edges };
	}, [graph, hiddenKinds, hiddenRelations, hiddenNodes, showStray]);
	const relationKinds = useMemo(() => {
		const counts = new Map<string, number>();
		for (const edge of graph.view.edges)
			counts.set(edge.kind, (counts.get(edge.kind) ?? 0) + 1);
		return [...counts].map(([kind, count]) => ({ kind, count }));
	}, [graph]);

	const chosenNode = graph.view.nodes.find((node) => node.id === chosen) ?? null;

	const expand = useStable(async (relation: string, direction: ExpandDirection) => {
		const reference = chosen ? parseReference(chosen) : null;
		if (!client || !reference) return;
		setExpanding(true);
		try {
			const reads = await Promise.all(
				expansionQueries(reference, relation, direction).map((query) =>
					client.query(query),
				),
			);
			setExtra((rows) => [...rows, ...reads.flatMap((read) => read.rows)]);
		} catch (error) {
			showErrorNotification({
				title: "The engine refused the expansion",
				content: describeRrdError(error),
			});
		} finally {
			setExpanding(false);
		}
	});

	if (!run) return null;
	if (!run.result) {
		return (
			<Text
				pl="md"
				c={run.program ? undefined : "red"}
				ff="mono"
				style={{ whiteSpace: "pre-wrap" }}
			>
				{runNote(run)}
			</Text>
		);
	}

	return (
		<Stack
			gap={0}
			h="100%"
			mih={0}
		>
			<RunSummary run={run} />
			{wiring && (
				<Text
					fz="xs"
					c="slate"
					px="sm"
					pb={4}
				>
					Reading the relations between these records...
				</Text>
			)}
			<Divider />
			{graph.view.nodes.length === 0 ? (
				<Center
					flex={1}
					mih={80}
					c="obsidian"
				>
					<Stack>
						<Icon
							path={iconRelation}
							mx="auto"
							size="lg"
						/>
						This result names no records or relations to draw
					</Stack>
				</Center>
			) : (
				<Group
					flex={1}
					mih={0}
					gap={0}
					wrap="nowrap"
					align="stretch"
				>
					<GraphCanvas
						snapshotName="Query result graph"
						flex={1}
						h="100%"
						nodes={shown.nodes.map(({ id, label }) => ({ id, label }))}
						edges={shown.edges}
						directed
						curved={!straightEdges}
						groupOf={groupOf}
						groups={groups}
						legendTitle="Color: Kind"
						selected={chosen}
						dimUnselected
						layoutKey={`${selected}:${run.query}`}
						onSelect={setChosen}
						hint="Click a record to inspect, expand or hide it"
						renderHover={(id) => {
							const node = graph.view.nodes.find((entry) => entry.id === id);
							return (
								<Stack gap={2}>
									<Text
										fz="sm"
										fw={600}
									>
										{node?.label ?? id}
									</Text>
									<Text
										fz="xs"
										c="slate"
										ff="monospace"
									>
										{id}
									</Text>
									{Object.entries(node?.properties ?? {})
										.slice(0, 5)
										.map(([name, value]) => (
											<Text
												key={name}
												fz="xs"
												truncate
											>
												{name}: {value}
											</Text>
										))}
								</Stack>
							);
						}}
					/>
					<Divider orientation="vertical" />
					<GraphSidebar
						records={graph.view.nodes.length}
						edges={graph.view.edges.length}
						stray={graph.stray.size}
						kinds={groups}
						hiddenKinds={hiddenKinds}
						onToggleKind={toggleKind}
						relationKinds={relationKinds}
						hiddenRelations={hiddenRelations}
						onToggleRelation={toggleRelation}
						showStray={showStray}
						onShowStray={(show) =>
							useConfigStore
								.getState()
								.updateConnection({ id: connection, graphShowStray: show })
						}
						straightEdges={straightEdges}
						onStraightEdges={(straight) =>
							useConfigStore
								.getState()
								.updateConnection({ id: connection, graphStraightEdges: straight })
						}
						onConfigureLabels={() =>
							openGraphLabelEditorModal(connection, schema, () => undefined)
						}
						relations={relations}
						selected={chosenNode}
						expanding={expanding}
						onInspect={() => {
							const reference = chosen ? parseReference(chosen) : null;
							if (reference) useInspector.getState().inspect(reference);
						}}
						onExpand={expand}
						onHide={() => {
							if (!chosen) return;
							setHiddenNodes((nodes) => new Set([...nodes, chosen]));
							setChosen(null);
						}}
						onReset={reset}
					/>
				</Group>
			)}
		</Stack>
	);
}
