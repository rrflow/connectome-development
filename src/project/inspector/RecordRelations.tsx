import { Badge, Group, Loader, Paper, Stack, Text } from "@mantine/core";
import { useQueries } from "@tanstack/react-query";
import type { RecordSession } from "~/project/inspector/useRecordRead";
import { relationEnds, type TableDeclaration } from "~/rrflow/client/mutations";
import {
	endOf,
	endpointQuery,
	type RecordReference,
	referenceKey,
} from "~/rrflow/client/references";
import { describeRrdError } from "~/rrflow/runtime";
import type { RrdQueryRowView } from "~/rrflow/session";
import { iconCircle } from "~/shared/assets/icons";
import { Icon } from "~/shared/ui/icon/Icon";
import { RecordLink } from "~/shared/ui/table/RecordLink";

/** Relations of one kind listed for each direction; a list cut there says so. */
const LISTED = 50;

/** Which end of a relation is this record, and what those relations are called. */
const SIDES = [
	{ end: "to", other: "from", name: "incoming", title: "Incoming relations" },
	{ end: "from", other: "to", name: "outgoing", title: "Outgoing relations" },
] as const;

type SideOf = (typeof SIDES)[number];

/** The relations of one kind at one end of the record, as far as they were read. */
interface Reading {
	kind: string;
	end: SideOf["end"];
	rows: RrdQueryRowView[];
	pending: boolean;
	failure: string | null;
}

const Heading = ({ children }: { children: string }) => (
	<Text
		c="bright"
		fw={600}
	>
		{children}
	</Text>
);

/** One relation: the record at its other end, and itself. */
function Relation(props: { kind: string; row: RrdQueryRowView; other: SideOf["other"] }) {
	const { kind, row, other } = props;
	const linked = endOf(row.values, other);
	return (
		<Group
			gap="xs"
			wrap="nowrap"
		>
			<Icon path={iconCircle} />
			<Stack
				gap={0}
				miw={0}
			>
				{linked && <RecordLink value={linked} />}
				<RecordLink
					value={{ family: "relation", kind, id: row.values.id }}
					fz="xs"
				/>
			</Stack>
		</Group>
	);
}

/** The relations on one side of the record, of every kind that may have it there. */
function Side({ side, readings }: { side: SideOf; readings: Reading[] }) {
	const mine = readings.filter(({ end }) => end === side.end);
	const pending = mine.some((reading) => reading.pending);
	const none = mine.every(({ rows, failure }) => rows.length === 0 && !failure);
	return (
		<div>
			<Heading>{side.title}</Heading>
			<Paper
				p="xs"
				mt={6}
				bg="var(--mantine-color-body)"
			>
				{pending && <Loader size="xs" />}
				{none && !pending && (
					<Text
						pl={6}
						c="dimmed"
						fz="sm"
					>
						No {side.name} relations found
					</Text>
				)}
				{mine.map(({ kind, rows, failure }) => (
					<div key={kind}>
						{rows.map((row) => (
							<Relation
								key={row.identity}
								kind={kind}
								row={row}
								other={side.other}
							/>
						))}
						{rows.length >= LISTED && (
							<Text
								fz="xs"
								c="slate"
							>
								Showing the first {LISTED} {kind} relations.
							</Text>
						)}
						{failure && (
							<Text
								fz="xs"
								c="red"
							>
								{kind}: {failure}
							</Text>
						)}
					</div>
				))}
			</Paper>
		</div>
	);
}

/** The two records a relation links. */
function Links({ kind, row }: { kind: string; row: RrdQueryRowView }) {
	const from = endOf(row.values, "from");
	const to = endOf(row.values, "to");
	return (
		<Stack gap="xs">
			<Heading>Links</Heading>
			{from && to ? (
				<Group gap="xs">
					<RecordLink value={from} />
					<Badge
						variant="light"
						size="sm"
					>
						{kind}
					</Badge>
					<RecordLink value={to} />
				</Group>
			) : (
				<Text
					c="dimmed"
					fz="sm"
				>
					The engine holds no endpoints for this relation now.
				</Text>
			)}
		</Stack>
	);
}

export interface RecordRelationsProps extends RecordSession {
	target: RecordReference;
	/** The row the engine holds for `target`. */
	row: RrdQueryRowView;
	tables: TableDeclaration[];
}

/**
 * The relations that reach a record and leave it, read at each end for every
 * kind of relation whose rules allow this kind of record there. For a
 * relation, the two records it links.
 */
export function RecordRelations(props: RecordRelationsProps) {
	const { client, sessionKey, target, row, tables } = props;
	const asked = tables
		.filter(({ model }) => target.family === "record" && model === "graph_relation")
		.flatMap((table) => {
			const allowed = relationEnds(table);
			return SIDES.filter(
				({ end }) => allowed[end].length === 0 || allowed[end].includes(target.kind),
			).map(({ end }) => ({ kind: table.name, end }));
		});
	const reads = useQueries({
		queries: asked.map(({ kind, end }) => ({
			queryKey: ["inspector-relations", sessionKey, kind, end, referenceKey(target)],
			queryFn: () => client.query(endpointQuery(kind, end, target, LISTED)),
		})),
	});

	if (target.family === "relation") {
		return (
			<Links
				kind={target.kind}
				row={row}
			/>
		);
	}
	const readings = asked.map((read, index): Reading => {
		const { data, isPending, isError, error } = reads[index];
		return {
			...read,
			rows: data?.rows ?? [],
			pending: isPending,
			failure: isError ? describeRrdError(error) : null,
		};
	});
	return (
		<Stack gap="md">
			{SIDES.map((side) => (
				<Side
					key={side.end}
					side={side}
					readings={readings}
				/>
			))}
		</Stack>
	);
}
