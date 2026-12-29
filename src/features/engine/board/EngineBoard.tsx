import { Badge, Group, Paper, SimpleGrid, Stack, Text, UnstyledButton } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { busyRetry } from "~/project/queries";
import type { RuntimeLensProps } from "~/project/types";
import { readMetrics } from "~/rrflow/metrics";
import type { RrdStorageView } from "~/rrflow/session";
import { Section } from "~/ui/Section";
import type { Activity, EngineReading } from "../cursor/model";
import {
	type BoardLink,
	type BoardPart,
	type BoardState,
	boardParts,
	boardSummary,
	STATE_LABEL,
} from "./board";
import classes from "./board.module.scss";

const COLOR: Record<BoardState, string> = {
	working: "teal",
	ready: "teal",
	idle: "gray",
	off: "gray",
	missing: "orange",
	unknown: "gray",
};

/** How often the measurements and collections are read again, in milliseconds. */
const REFRESH_MS = 5_000;

export interface EngineBoardProps extends Pick<RuntimeLensProps, "client" | "sessionKey"> {
	storage: RrdStorageView;
	reading: EngineReading;
	activity: Activity | null;
	records: number | null;
	relations: number | null;
	queryMs: number | null;
	/** Opens the view that shows a part in full. */
	onOpen?: (link: BoardLink) => void;
}

/** Every part of the engine on one screen: what it is for, and what it is doing. */
export function EngineBoard({
	client,
	sessionKey,
	storage,
	reading,
	activity,
	records,
	relations,
	queryMs,
	onOpen,
}: EngineBoardProps) {
	// A session that may not read these still sees the rest of the board.
	const metrics = useQuery({
		queryKey: ["rrd-metrics", sessionKey],
		queryFn: () => readMetrics(client.profile),
		refetchInterval: REFRESH_MS,
		retry: false,
	});
	const collections = useQuery({
		queryKey: ["rrd-engine-board-collections", sessionKey],
		queryFn: () => client.vectorCollections(),
		refetchInterval: REFRESH_MS,
		...busyRetry,
	});
	const parts = boardParts({
		reading,
		activity,
		indexes: storage.query_indexes,
		collections: collections.data?.collections ?? null,
		artifacts: storage.vector_artifacts,
		metrics: metrics.data ?? null,
		records,
		relations,
		queryMs,
	});

	return (
		<Section
			title="The engine at work"
			description="Each part of the engine, what it is for, and what it is doing right now. Open a part to see it in full."
		>
			<Text
				fw={600}
				c="bright"
				mb="md"
				data-engine-board-summary
			>
				{boardSummary(parts)}
			</Text>
			<SimpleGrid
				cols={{ base: 1, sm: 2, lg: 3, xl: 5 }}
				aria-label="The engine's parts"
			>
				{parts.map((part) => (
					<PartTile
						key={part.id}
						part={part}
						onOpen={onOpen}
					/>
				))}
			</SimpleGrid>
		</Section>
	);
}

function PartTile({ part, onOpen }: { part: BoardPart; onOpen?: (link: BoardLink) => void }) {
	const link = part.link;
	const body = (
		<Paper
			p="md"
			h="100%"
			className={classes.tile}
			data-state={part.state}
			data-engine-part={part.id}
		>
			<Stack gap={6}>
				<Group
					justify="space-between"
					wrap="nowrap"
					align="flex-start"
				>
					<div>
						<Text
							fw={700}
							c="bright"
						>
							{part.title}
						</Text>
						<Text
							fz="xs"
							c="slate"
							ff="monospace"
						>
							{part.part}
						</Text>
					</div>
					<Badge
						size="sm"
						variant={part.state === "working" ? "filled" : "light"}
						color={COLOR[part.state]}
					>
						{STATE_LABEL[part.state]}
					</Badge>
				</Group>
				<Text
					fz="sm"
					c="slate"
				>
					{part.what}
				</Text>
				<Text
					fz="sm"
					c="bright"
				>
					{part.now}
				</Text>
				{part.why && (
					<Text
						fz="xs"
						c="slate"
					>
						{part.why}
					</Text>
				)}
				{link && onOpen && (
					<Text
						fz="xs"
						c="teal"
						fw={600}
					>
						Open
					</Text>
				)}
			</Stack>
		</Paper>
	);
	return link && onOpen ? (
		<UnstyledButton
			h="100%"
			onClick={() => onOpen(link)}
			aria-label={`${part.title}: ${STATE_LABEL[part.state]}. Open`}
		>
			{body}
		</UnstyledButton>
	) : (
		body
	);
}
