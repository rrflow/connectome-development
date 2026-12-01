import {
	Alert,
	Badge,
	Box,
	Button,
	Collapse,
	Divider,
	Group,
	Loader,
	Paper,
	Progress,
	ScrollArea,
	SegmentedControl,
	Select,
	Stack,
	Table,
	Text,
	UnstyledButton,
} from "@mantine/core";
import { skipToken, useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Icon } from "~/components/Icon";
import { Label } from "~/components/Label";
import type {
	RrdMapPointView,
	RrdNodeView,
	RrdReference,
	RrdVectorMapProgressView,
} from "~/rrflow/session";
import {
	iconChevronDown,
	iconChevronUp,
	iconErrorCircle,
	iconRefresh,
	iconRelation,
} from "~/shared/assets/icons";
import { Section } from "~/shared/components/Section";
import { type CanvasEdge, type CanvasNode, GraphCanvas } from "~/shared/graph/GraphCanvas";
import { type ColorGroup, colorOptions, grouping } from "~/shared/graph/groups";
import { databaseQuery, quantizationsQuery } from "../api/queries";
import { Term } from "../components/glossary";
import { InspectorObject, InspectorPanel } from "../components/inspector";
import classes from "../style.module.scss";
import type { RecordFocusProps, RuntimeLensProps } from "../types";
import { formatCount, formatTime } from "../utils/format";
import { activeGenerations, methodLabel, SearchGenerations } from "./quantization-tab";

/** Points requested per page while browsing; the contract bounds the maximum natively. */
const POINT_PAGE_SIZE = 50;
const SIMILAR_COUNTS = ["5", "10", "20"];
// Fills the work pane under the project bar, tabs and this lens's own controls.
const CANVAS_HEIGHT = "clamp(320px, calc(100dvh - 290px), 1100px)";
const NO_RECORD_GROUP = "no-record";

function referenceText(reference: RrdReference) {
	return `${reference.kind}:${reference.id}`;
}

function formatScore(score: number) {
	return score.toFixed(3);
}

function formatDuration(ms: number) {
	return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
}

/** Searches finished before the remaining time is estimated from their pace. */
const MIN_SEARCHES_FOR_ESTIMATE = 8;

/**
 * A similarity-map build in progress. It lives in the query cache rather than
 * component state, so switching lenses mid-build keeps the progress.
 */
interface MapBuild extends Omit<RrdVectorMapProgressView, "points"> {
	/** The drawn points, known as soon as the searches start. */
	points: RrdMapPointView[];
	/** When the searches started, on this window's clock. */
	startedAt: number;
}

/** The next build state after one progress message. */
function advance(previous: MapBuild | null | undefined, message: RrdVectorMapProgressView) {
	const { points, ...progress } = message;
	// The first message arrives as the searches start, with the points.
	if (points) return { ...progress, points, startedAt: Date.now() };
	return previous ? { ...previous, ...progress } : null;
}

function percent(build: MapBuild) {
	return build.total === 0 ? 100 : (build.searched / build.total) * 100;
}

/** Remaining time at the pace of the searches so far, once there is a pace. */
function remaining(build: MapBuild) {
	if (build.searched < MIN_SEARCHES_FOR_ESTIMATE || build.searched >= build.total) return null;
	const perSearch = (Date.now() - build.startedAt) / build.searched;
	const seconds = Math.ceil((perSearch * (build.total - build.searched)) / 1000);
	return seconds < 60 ? `about ${seconds} s left` : `about ${Math.ceil(seconds / 60)} min left`;
}

function MapBuildProgress({ build }: { build: MapBuild | null }) {
	if (!build) {
		return (
			<Stack
				h="100%"
				justify="center"
				align="center"
				gap="xs"
			>
				<Loader />
				<Text c="slate">Reading the collection's vectors…</Text>
			</Stack>
		);
	}
	const estimate = remaining(build);
	return (
		<Stack
			h="100%"
			justify="center"
			align="center"
			gap="sm"
			px="xl"
		>
			<Text
				fw={600}
				c="bright"
			>
				Finding each record's nearest neighbours
			</Text>
			<Progress
				w="100%"
				maw={420}
				color="violet"
				value={percent(build)}
				animated
			/>
			<Text
				fz="sm"
				c="slate"
				ta="center"
				maw={520}
			>
				{formatCount(build.searched)} of {formatCount(build.total)} searches done
				{estimate ? ` · ${estimate}` : ""}. The engine runs one exact search per record, so
				the map takes longer as the collection grows. Other lenses keep working meanwhile.
			</Text>
		</Stack>
	);
}

export function VectorsTab({
	client,
	sessionKey,
	selected,
	onSelect,
	colorBy,
	onOpenLens,
}: RuntimeLensProps & RecordFocusProps) {
	const catalogue = useQuery({
		queryKey: ["rrd-vector-collections", sessionKey],
		queryFn: () => client.vectorCollections(),
	});
	const database = useQuery(databaseQuery(client, sessionKey));
	const [collectionId, setCollectionId] = useState<string | null>(null);
	const [vectorName, setVectorName] = useState<string | null>(null);
	const [similarCount, setSimilarCount] = useState("10");
	const [browseOpen, setBrowseOpen] = useState(false);

	const collections = catalogue.data?.collections ?? [];
	const collection =
		collections.find((candidate) => candidate.collection_id === collectionId) ?? collections[0];
	const vector =
		collection?.vectors.find((candidate) => candidate.name === vectorName) ??
		collection?.vectors[0];

	const queryClient = useQueryClient();
	const buildKey = ["rrd-vector-map-build", sessionKey, collection?.collection_id, vector?.name];
	const map = useQuery({
		queryKey: ["rrd-vector-map", sessionKey, collection?.collection_id, vector?.name],
		enabled: Boolean(collection && vector),
		staleTime: Number.POSITIVE_INFINITY,
		queryFn: () => {
			queryClient.setQueryData<MapBuild | null>(buildKey, null);
			return client.vectorMap(
				{
					collection_id: collection?.collection_id ?? "",
					vector_name: vector?.name ?? "",
				},
				(message) =>
					queryClient.setQueryData<MapBuild | null>(buildKey, (previous) =>
						advance(previous, message),
					),
			);
		},
	});
	// Read-only view of the build the map query writes; it never fetches.
	const build =
		useQuery<MapBuild | null>({ queryKey: buildKey, queryFn: skipToken }).data ?? null;

	const graph = database.data?.graph;
	const records = useMemo(
		() => new Map<string, RrdNodeView>(graph?.nodes.map((node) => [node.id, node]) ?? []),
		[graph],
	);
	const colorOption = useMemo(() => {
		const options = graph ? colorOptions(graph) : [];
		return options.find((option) => option.value === colorBy) ?? options[0];
	}, [graph, colorBy]);
	const recordGroups = useMemo(
		() => (graph && colorOption ? grouping(graph, colorOption.value) : null),
		[graph, colorOption],
	);

	const points = map.data?.points ?? build?.points;
	const pointIds = useMemo(
		() => points?.map((point) => referenceText(point.reference)) ?? [],
		[points],
	);
	const subjectOf = useMemo(
		() =>
			new Map(
				points?.map((point) => [
					referenceText(point.reference),
					referenceText(point.subject),
				]) ?? [],
			),
		[points],
	);
	const labelOf = (point: string) => {
		const subject = subjectOf.get(point) ?? point;
		return records.get(subject)?.label ?? subject;
	};
	const canvasNodes = useMemo<CanvasNode[]>(
		() =>
			points?.map((point) => {
				const subject = referenceText(point.subject);
				return {
					id: referenceText(point.reference),
					label: records.get(subject)?.label ?? subject,
				};
			}) ?? [],
		[points, records],
	);
	const canvasEdges = useMemo<CanvasEdge[]>(() => {
		const data = map.data;
		if (!data) return [];
		// One line per pair; nearer neighbours pull harder. Rank, not score,
		// sets the pull so every metric lays out the same way.
		const pairs = new Map<string, CanvasEdge>();
		for (const link of data.links) {
			const [a, b] = [pointIds[link.from], pointIds[link.to]].sort();
			const key = `${a}|${b}`;
			const weight = (data.neighbours + 1 - link.rank) / data.neighbours;
			const existing = pairs.get(key);
			if (!existing || (existing.weight ?? 0) < weight) {
				pairs.set(key, { id: key, from: a, to: b, weight });
			}
		}
		return [...pairs.values()];
	}, [map.data, pointIds]);
	const mapGroups = useMemo(() => {
		const groupOf = new Map<string, string>();
		let unmatched = 0;
		for (const [point, subject] of subjectOf) {
			const group = recordGroups?.groupOf.get(subject);
			if (group) {
				groupOf.set(point, group);
			} else {
				groupOf.set(point, NO_RECORD_GROUP);
				unmatched += 1;
			}
		}
		const groups: ColorGroup[] = [...(recordGroups?.groups ?? [])];
		if (unmatched > 0) {
			groups.push({
				id: NO_RECORD_GROUP,
				label: "Record not in the graph",
				palette: null,
				total: unmatched,
			});
		}
		return { groupOf, groups };
	}, [subjectOf, recordGroups]);
	const colorOfPoint = (point: string) => {
		const group = mapGroups.groups.find(
			(candidate) => candidate.id === mapGroups.groupOf.get(point),
		);
		return group?.palette
			? `var(--mantine-color-${group.palette}-6)`
			: "var(--mantine-color-obsidian-4)";
	};

	const selectedPoint = useMemo(
		() =>
			selected
				? points?.find((point) => referenceText(point.subject) === selected)
				: undefined,
		[points, selected],
	);
	const selectedPointId = selectedPoint ? referenceText(selectedPoint.reference) : null;
	const search = useQuery({
		queryKey: [
			"rrd-vector-search",
			sessionKey,
			collection?.collection_id,
			vector?.name,
			selectedPointId,
			similarCount,
		],
		enabled: Boolean(collection && vector && selectedPoint),
		staleTime: Number.POSITIVE_INFINITY,
		queryFn: () => {
			if (!selectedPoint) throw new Error("No vector is selected");
			return client.vectorSearch({
				collection_id: collection?.collection_id ?? "",
				vector_name: vector?.name ?? "",
				example: selectedPoint.reference,
				// The query point is its own best match.
				top_k: Number(similarCount) + 1,
			});
		},
	});
	const similar = useMemo(
		() =>
			search.data?.hits
				.filter((hit) => referenceText(hit.reference) !== selectedPointId)
				.slice(0, Number(similarCount)) ?? [],
		[search.data, selectedPointId, similarCount],
	);
	const highlighted = useMemo(
		() => new Set(similar.map((hit) => referenceText(hit.reference))),
		[similar],
	);

	const browse = useInfiniteQuery({
		queryKey: ["rrd-vector-points", sessionKey, collection?.collection_id, vector?.name],
		enabled: Boolean(collection && vector && browseOpen),
		initialPageParam: null as RrdReference | null,
		queryFn: ({ pageParam }) =>
			client.vectorPoints({
				collection_id: collection?.collection_id ?? "",
				vector_name: vector?.name ?? "",
				after: pageParam,
				limit: POINT_PAGE_SIZE,
			}),
		getNextPageParam: (page) => page.next_after ?? undefined,
	});
	const generations = useQuery(
		quantizationsQuery(client, sessionKey, collection?.collection_id, vector?.name),
	);

	if (catalogue.isPending) {
		return (
			<Group justify="center">
				<Loader />
			</Group>
		);
	}

	if (catalogue.isError) {
		return (
			<Alert
				color="red"
				title="The vector catalogue could not be read"
				icon={<Icon path={iconErrorCircle} />}
			>
				{catalogue.error instanceof Error ? catalogue.error.message : "Unknown RRD error"}
			</Alert>
		);
	}

	if (!collection || !vector) {
		return (
			<Section
				title="Vectors"
				description={
					<>
						This engram has no vector <Term id="collection">collections</Term> yet.
					</>
				}
			/>
		);
	}

	const loaded = browse.data?.pages.flatMap((page) => page.points) ?? [];
	const topScore = similar[0]?.score ?? 1;
	const data = map.data;
	const selectedRecord = selected ? records.get(selected) : undefined;
	const [served] = activeGenerations(generations.data?.generations);

	return (
		<Stack gap="xl">
			<Section
				title="Vectors"
				description={
					<>
						Collection{" "}
						<Text
							span
							inherit
							fw={700}
						>
							{collection.collection_id}
						</Text>{" "}
						keeps a <Term id="vector">vector</Term> for each record:{" "}
						{formatCount(vector.dimensions)} numbers computed by the{" "}
						<Term id="embedding">embedding model</Term> and compared by {vector.metric}{" "}
						<Term id="similarity">similarity</Term>. Records whose vectors sit close
						together have similar content.
					</>
				}
				rightSection={
					<Button
						variant="light"
						size="xs"
						leftSection={<Icon path={iconRefresh} />}
						loading={catalogue.isFetching || map.isFetching}
						onClick={() => {
							catalogue.refetch();
							map.refetch();
						}}
					>
						Refresh
					</Button>
				}
			>
				<Group
					gap="sm"
					align="flex-end"
				>
					{collections.length > 1 && (
						<Select
							w={260}
							label="Collection"
							data={collections.map((candidate) => candidate.collection_id)}
							value={collection.collection_id}
							allowDeselect={false}
							onChange={(value) => {
								setCollectionId(value);
								setVectorName(null);
							}}
						/>
					)}
					{collection.vectors.length > 1 && (
						<Select
							w={220}
							label="Named vector"
							data={collection.vectors.map((candidate) => candidate.name)}
							value={vector.name}
							allowDeselect={false}
							onChange={setVectorName}
						/>
					)}
					<Group gap={6}>
						<Badge
							variant="light"
							tt="none"
						>
							{vector.name}
						</Badge>
						<Badge variant="light">{formatCount(vector.dimensions)} numbers each</Badge>
						<Badge variant="light">{vector.metric}</Badge>
						<Badge variant="light">{vector.memory_tier} tier</Badge>
						<Badge
							variant="outline"
							tt="none"
							title={vector.embedding_model_digest ?? undefined}
							maw={420}
						>
							{vector.embedding_model ?? "caller-supplied vectors"}
						</Badge>
						{generations.data && (
							<Badge
								variant="light"
								color={served ? "green" : "gray"}
								tt="none"
								title={
									served
										? "Approximate search reads this active generation, then reranks exactly"
										: "No generation is active, so every search is exact"
								}
							>
								{served
									? `${methodLabel(served.method)} · generation ${formatCount(served.generation)}`
									: "exact search only"}
							</Badge>
						)}
					</Group>
				</Group>

				<Paper
					h={CANVAS_HEIGHT}
					pos="relative"
					style={{ overflow: "hidden" }}
				>
					{map.isFetching && !map.isPending && build && (
						<Progress
							size={3}
							radius={0}
							value={percent(build)}
							pos="absolute"
							top={0}
							left={0}
							right={0}
							style={{ zIndex: 3 }}
							aria-label={`Rebuilding the map: ${build.searched} of ${build.total} searches done`}
						/>
					)}
					{map.isPending ? (
						<MapBuildProgress build={build} />
					) : map.isError ? (
						<Box p="md">
							<Alert
								color="red"
								title="The similarity map could not be built"
								icon={<Icon path={iconErrorCircle} />}
							>
								{map.error instanceof Error
									? map.error.message
									: "Unknown RRD error"}
							</Alert>
						</Box>
					) : canvasNodes.length === 0 ? (
						<Group
							h="100%"
							justify="center"
						>
							<Text c="slate">This collection holds no vectors yet.</Text>
						</Group>
					) : (
						<GraphCanvas
							h="100%"
							nodes={canvasNodes}
							edges={canvasEdges}
							directed={false}
							groupOf={mapGroups.groupOf}
							groups={mapGroups.groups}
							legendTitle={`Color: ${colorOption?.label ?? "Kind"}`}
							selected={selectedPointId}
							highlighted={highlighted}
							dimUnselected
							onSelect={(point) =>
								onSelect(point ? (subjectOf.get(point) ?? null) : null)
							}
							hint="Close dots have similar vectors · click one to find its nearest"
							renderHover={(point) => {
								const index = pointIds.indexOf(point);
								const nearest = data?.links.find(
									(link) => link.from === index && link.rank === 1,
								);
								return (
									<Stack gap={4}>
										<Text
											fw={700}
											c="bright"
											lineClamp={2}
										>
											{labelOf(point)}
										</Text>
										{nearest && (
											<Text fz="xs">
												Nearest: {labelOf(pointIds[nearest.to])} (
												{formatScore(nearest.score)})
											</Text>
										)}
										<Text
											fz="xs"
											c="slate"
										>
											Click to list its most similar records
										</Text>
									</Stack>
								);
							}}
						/>
					)}
				</Paper>
				<InspectorPanel>
					{selected ? (
						<InspectorObject
							kind={<Badge variant="light">Vector</Badge>}
							title={selectedRecord?.label ?? selected}
							identity={selectedPointId ?? selected}
							actions={
								<>
									<Button
										size="xs"
										variant="light"
										leftSection={<Icon path={iconRelation} />}
										onClick={() => onOpenLens("records")}
									>
										Show its relations
									</Button>
									<Button
										size="xs"
										variant="subtle"
										color="obsidian"
										onClick={() => onSelect(null)}
									>
										Clear
									</Button>
								</>
							}
							plain={
								<>
									This record's <Term id="vector">vector</Term> is a list of
									numbers that stands for its content. The records below are the
									closest ones RRFlow found, so they are likely to be about
									similar things.
								</>
							}
							details={
								search.data ? (
									<Table
										fz="sm"
										verticalSpacing={4}
									>
										<Table.Tbody>
											<Table.Tr>
												<Table.Td c="slate">Search</Table.Td>
												<Table.Td ta="right">
													{search.data.exact ? "Exact" : "Approximate"}
												</Table.Td>
											</Table.Tr>
											<Table.Tr>
												<Table.Td c="slate">Keys examined</Table.Td>
												<Table.Td ta="right">
													{formatCount(search.data.keys_examined)}
												</Table.Td>
											</Table.Tr>
											<Table.Tr>
												<Table.Td c="slate">Candidates compared</Table.Td>
												<Table.Td ta="right">
													{formatCount(search.data.selected_candidates)}{" "}
													of{" "}
													{formatCount(search.data.canonical_candidates)}
												</Table.Td>
											</Table.Tr>
											<Table.Tr>
												<Table.Td c="slate">Cursor</Table.Td>
												<Table.Td ta="right">
													{formatCount(search.data.known_at_cursor)}
												</Table.Td>
											</Table.Tr>
										</Table.Tbody>
									</Table>
								) : (
									<Text
										fz="sm"
										c="slate"
									>
										No search has finished for this record yet.
									</Text>
								)
							}
							raw={{ point: selectedPoint ?? null, search: search.data ?? null }}
							links={
								<Stack gap="sm">
									{!selectedPoint && !points ? (
										<Group gap="xs">
											<Loader size="xs" />
											<Text
												fz="sm"
												c="slate"
											>
												Finding this record's vector…
											</Text>
										</Group>
									) : !selectedPoint ? (
										<Text
											fz="sm"
											c="slate"
										>
											{(data?.truncated ?? build?.truncated)
												? "This record's vector is beyond the part of the collection the map draws."
												: "This record has no vector in this collection."}
										</Text>
									) : (
										<>
											<Group
												justify="space-between"
												align="flex-end"
											>
												<Box>
													<Label mb={0}>Most similar records</Label>
													<Text
														fz="xs"
														c="slate"
													>
														<Term id="exact">Exact search</Term> by the
														engine
													</Text>
												</Box>
												<SegmentedControl
													size="xs"
													value={similarCount}
													onChange={setSimilarCount}
													data={SIMILAR_COUNTS}
												/>
											</Group>
											{search.isPending ? (
												<Group justify="center">
													<Loader size="sm" />
												</Group>
											) : search.isError ? (
												<Alert
													color="red"
													title="Search rejected"
													icon={<Icon path={iconErrorCircle} />}
												>
													{search.error instanceof Error
														? search.error.message
														: "Unknown RRD error"}
												</Alert>
											) : (
												<Stack gap={2}>
													{similar.map((hit) => {
														const point = referenceText(hit.reference);
														const subject = referenceText(hit.subject);
														return (
															<UnstyledButton
																key={point}
																px={6}
																py={4}
																className={classes.row}
																onClick={() => onSelect(subject)}
															>
																<Group
																	gap={8}
																	wrap="nowrap"
																>
																	<Box
																		w={9}
																		h={9}
																		bg={colorOfPoint(point)}
																		style={{
																			borderRadius: "50%",
																			flexShrink: 0,
																		}}
																	/>
																	<Text
																		fz="sm"
																		truncate
																		title={
																			records.get(subject)
																				?.label ?? subject
																		}
																	>
																		{records.get(subject)
																			?.label ?? subject}
																	</Text>
																	<Text
																		fz="xs"
																		ff="monospace"
																		ml="auto"
																	>
																		{formatScore(hit.score)}
																	</Text>
																</Group>
																<Progress
																	mt={4}
																	size="xs"
																	value={
																		topScore > 0
																			? Math.max(
																					0,
																					(hit.score /
																						topScore) *
																						100,
																				)
																			: 0
																	}
																	color="violet"
																/>
															</UnstyledButton>
														);
													})}
												</Stack>
											)}
										</>
									)}
								</Stack>
							}
						/>
					) : (
						<Stack gap="sm">
							<Label>How to read this map</Label>
							<Text fz="sm">
								Each dot is one record's vector. Lines join every vector to its{" "}
								{data?.neighbours ?? 5}{" "}
								<Term id="neighbours">nearest neighbours</Term>, as the engine's{" "}
								<Term id="exact">exact search</Term> returned them, so dots that sit
								together have similar content.
							</Text>
							<Text fz="sm">
								Colors match Records &amp; relations: you can see whether records
								that link to each other also read alike.
							</Text>
							{data && (
								<>
									<Divider />
									<Table
										fz="sm"
										verticalSpacing={4}
									>
										<Table.Tbody>
											<Table.Tr>
												<Table.Td c="slate">Vectors drawn</Table.Td>
												<Table.Td ta="right">
													{formatCount(data.points.length)}
													{data.truncated ? " (first part)" : ""}
												</Table.Td>
											</Table.Tr>
											<Table.Tr>
												<Table.Td c="slate">Exact searches</Table.Td>
												<Table.Td ta="right">
													{formatCount(data.searches)}
												</Table.Td>
											</Table.Tr>
											<Table.Tr>
												<Table.Td c="slate">Keys examined</Table.Td>
												<Table.Td ta="right">
													{formatCount(data.keys_examined)}
												</Table.Td>
											</Table.Tr>
											<Table.Tr>
												<Table.Td c="slate">Built in</Table.Td>
												<Table.Td ta="right">
													{formatDuration(data.elapsed_ms)}
												</Table.Td>
											</Table.Tr>
											<Table.Tr>
												<Table.Td c="slate">
													<Term id="cursor">Cursor</Term>
												</Table.Td>
												<Table.Td ta="right">
													{formatCount(data.known_at_cursor_min)}
													{data.known_at_cursor_max !==
													data.known_at_cursor_min
														? `–${formatCount(data.known_at_cursor_max)}`
														: ""}
												</Table.Td>
											</Table.Tr>
										</Table.Tbody>
									</Table>
									{data.truncated && (
										<Text
											fz="xs"
											c="slate"
										>
											The collection holds more vectors than the map draws;
											the map shows the first{" "}
											{formatCount(data.points.length)} in reference order.
										</Text>
									)}
									{data.unsearchable > 0 && (
										<Text
											fz="xs"
											c="slate"
										>
											{formatCount(data.unsearchable)} vectors are not dense,
											so they are drawn without neighbours.
										</Text>
									)}
								</>
							)}
						</Stack>
					)}
				</InspectorPanel>
			</Section>

			<SearchGenerations
				client={client}
				sessionKey={sessionKey}
				collection={collection}
				vector={vector}
				selectedPoint={selectedPoint}
				labelOf={(subject) => records.get(subject)?.label ?? subject}
				colorOf={colorOfPoint}
				onSelect={onSelect}
			/>

			<Section
				title={
					<>
						Stored <Term id="point">points</Term>
					</>
				}
				description={`Every vector in ${collection.collection_id}, in reference order, with its first numbers.`}
				rightSection={
					<Button
						variant="light"
						size="xs"
						rightSection={<Icon path={browseOpen ? iconChevronUp : iconChevronDown} />}
						onClick={() => setBrowseOpen((open) => !open)}
					>
						{browseOpen ? "Hide points" : "Browse points"}
					</Button>
				}
			>
				<Collapse in={browseOpen}>
					{browse.isError && (
						<Alert
							color="red"
							title="Point scroll failed"
							icon={<Icon path={iconErrorCircle} />}
						>
							{browse.error instanceof Error
								? browse.error.message
								: "Unknown RRD error"}
						</Alert>
					)}
					<Paper p="md">
						<ScrollArea.Autosize mah={480}>
							<Table
								fz="sm"
								striped
								stickyHeader
							>
								<Table.Thead>
									<Table.Tr>
										<Table.Th>Point</Table.Th>
										<Table.Th>Record</Table.Th>
										<Table.Th>Numbers</Table.Th>
										<Table.Th>Length ‖v‖</Table.Th>
										<Table.Th>First numbers</Table.Th>
										<Table.Th>Cursor</Table.Th>
									</Table.Tr>
								</Table.Thead>
								<Table.Tbody>
									{loaded.map((point) => {
										const subject = referenceText(point.subject);
										return (
											<Table.Tr key={referenceText(point.reference)}>
												<Table.Td ff="monospace">
													{point.reference.id}
												</Table.Td>
												<Table.Td>
													<UnstyledButton
														onClick={() => onSelect(subject)}
														title={subject}
													>
														<Text
															fz="sm"
															truncate
															maw={260}
														>
															{records.get(subject)?.label ?? subject}
														</Text>
													</UnstyledButton>
												</Table.Td>
												<Table.Td>{formatCount(point.dimensions)}</Table.Td>
												<Table.Td ff="monospace">
													{point.norm.toFixed(4)}
												</Table.Td>
												<Table.Td
													ff="monospace"
													fz="xs"
												>
													{point.preview
														.map((component) => component.toFixed(3))
														.join("  ")}
												</Table.Td>
												<Table.Td>
													{formatCount(point.source_cursor)}
												</Table.Td>
											</Table.Tr>
										);
									})}
								</Table.Tbody>
							</Table>
						</ScrollArea.Autosize>
						<Group
							justify="space-between"
							mt="sm"
						>
							<Text
								fz="xs"
								c="slate"
							>
								{formatCount(loaded.length)} loaded · updated{" "}
								{formatTime(collection.updated_at_unix_ms)}
							</Text>
							<Button
								size="xs"
								variant="light"
								disabled={!browse.hasNextPage}
								loading={browse.isFetchingNextPage || browse.isPending}
								onClick={() => browse.fetchNextPage()}
							>
								{browse.hasNextPage ? "Load more" : "All points loaded"}
							</Button>
						</Group>
					</Paper>
				</Collapse>
			</Section>
		</Stack>
	);
}
