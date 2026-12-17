import { Badge, Group, Loader, Paper, Stack, Text } from "@mantine/core";
import { useQueries } from "@tanstack/react-query";
import { RecordLink } from "~/components/RecordLink";
import { relationEnds, type TableDeclaration } from "~/rrflow/client/mutations";
import { endOf, endpointQuery, type RecordReference } from "~/rrflow/client/references";
import { describeRrdError } from "~/rrflow/runtime";
import type { RrdQueryRowView, RrdSessionClient } from "~/rrflow/session";
import { iconCircle } from "~/shared/assets/icons";
import { Icon } from "~/shared/ui/icon/Icon";

/** Relations of one kind listed per direction; a read past it says so. */
const LINKS_PER_KIND = 50;

interface Link {
	relation: RecordReference;
	other: RecordReference | null;
}

function RelationsList({
	name,
	links,
	loading,
	failures,
	cut,
}: {
	name: string;
	links: Link[];
	loading: boolean;
	failures: string[];
	cut: string[];
}) {
	return (
		<Paper
			p="xs"
			mt={6}
			bg="var(--mantine-color-body)"
		>
			{loading && <Loader size="xs" />}
			{!loading && links.length === 0 && failures.length === 0 && (
				<Text
					pl={6}
					c="dimmed"
					fz="sm"
				>
					No {name} relations found
				</Text>
			)}
			{links.map((link) => (
				<Group
					key={`${link.relation.kind}:${link.relation.id}`}
					gap="xs"
					wrap="nowrap"
				>
					<Icon path={iconCircle} />
					<Stack
						gap={0}
						miw={0}
					>
						{link.other && <RecordLink value={link.other} />}
						<RecordLink
							value={link.relation}
							c="slate"
							fz="xs"
						/>
					</Stack>
				</Group>
			))}
			{cut.map((kind) => (
				<Text
					key={kind}
					fz="xs"
					c="slate"
				>
					Showing the first {LINKS_PER_KIND} {kind} relations.
				</Text>
			))}
			{failures.map((failure) => (
				<Text
					key={failure}
					fz="xs"
					c="red"
				>
					{failure}
				</Text>
			))}
		</Paper>
	);
}

export interface RecordRelationsProps {
	client: RrdSessionClient;
	sessionKey: string;
	target: RecordReference;
	/** The row read for `target`, when the engine holds it. */
	row: RrdQueryRowView | undefined;
	tables: TableDeclaration[];
}

/**
 * The relations that reach a record and leave it, read by their endpoints for
 * every relation kind whose rules allow this record's kind; for a relation,
 * the two records it links.
 */
export function RecordRelations({ client, sessionKey, target, row, tables }: RecordRelationsProps) {
	const relations =
		target.family === "record"
			? tables.filter((table) => table.model === "graph_relation")
			: [];
	const reads = relations.flatMap((table) => {
		const ends = relationEnds(table);
		return (["to", "from"] as const)
			.filter((end) => ends[end].length === 0 || ends[end].includes(target.kind))
			.map((end) => ({ kind: table.name, end }));
	});
	const results = useQueries({
		queries: reads.map((read) => ({
			queryKey: [
				"inspector-relations",
				sessionKey,
				read.kind,
				read.end,
				target.kind,
				target.id,
			],
			queryFn: () => client.query(endpointQuery(read.kind, read.end, target, LINKS_PER_KIND)),
		})),
	});

	if (target.family === "relation") {
		const from = row ? endOf(row.values, "from") : null;
		const to = row ? endOf(row.values, "to") : null;
		return (
			<Stack gap="xs">
				<Text
					c="bright"
					fw={600}
				>
					Links
				</Text>
				{from && to ? (
					<Group gap="xs">
						<RecordLink value={from} />
						<Badge
							variant="light"
							size="sm"
						>
							{target.kind}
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

	const side = (end: "from" | "to") => {
		const links: Link[] = [];
		const failures: string[] = [];
		const cut: string[] = [];
		reads.forEach((read, index) => {
			if (read.end !== end) return;
			const result = results[index];
			if (result.isError) failures.push(`${read.kind}: ${describeRrdError(result.error)}`);
			const rows = result.data?.rows ?? [];
			if (rows.length >= LINKS_PER_KIND) cut.push(read.kind);
			for (const relation of rows) {
				const id = relation.values.id;
				if (!id) continue;
				links.push({
					relation: { family: "relation", kind: read.kind, id },
					other: endOf(relation.values, end === "from" ? "to" : "from"),
				});
			}
		});
		const loading = reads.some((read, index) => read.end === end && results[index].isPending);
		return { links, failures, cut, loading };
	};

	return (
		<Stack gap={0}>
			<Text
				c="bright"
				fw={600}
			>
				Incoming relations
			</Text>
			<RelationsList
				name="incoming"
				{...side("to")}
			/>
			<Text
				c="bright"
				fw={600}
				mt="md"
			>
				Outgoing relations
			</Text>
			<RelationsList
				name="outgoing"
				{...side("from")}
			/>
		</Stack>
	);
}
