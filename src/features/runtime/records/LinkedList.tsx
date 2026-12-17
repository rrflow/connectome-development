import { Box, Stack, Text } from "@mantine/core";
import type { RrdEdgeView, RrdNodeView } from "~/rrflow/session";
import { formatCount } from "~/shared/lib/format";
import { Label } from "~/shared/ui/text/Label";
import { RecordRow } from "./RecordRow";

/** Linked records listed per direction before the list says how many remain. */
const MAX_LINKED_LISTED = 50;

export interface LinkedRecord {
	relation: RrdEdgeView;
	record: RrdNodeView;
}

interface LinkedListProps {
	title: string;
	links: LinkedRecord[];
	showRelationKind: boolean;
	colorOf: (record: string) => string;
	onSelect: (record: string) => void;
}

export function LinkedList({ title, links, showRelationKind, colorOf, onSelect }: LinkedListProps) {
	return (
		<Box>
			<Label>
				{title} ({formatCount(links.length)})
			</Label>
			{links.length === 0 ? (
				<Text
					fz="sm"
					c="slate"
				>
					None.
				</Text>
			) : (
				<Stack gap={2}>
					{links.slice(0, MAX_LINKED_LISTED).map(({ relation, record }) => (
						<RecordRow
							key={relation.id}
							record={record}
							color={colorOf(record.id)}
							detail={showRelationKind ? relation.kind : undefined}
							onSelect={onSelect}
						/>
					))}
					{links.length > MAX_LINKED_LISTED && (
						<Text
							fz="xs"
							c="slate"
						>
							and {formatCount(links.length - MAX_LINKED_LISTED)} more — open the
							neighbourhood to see them all.
						</Text>
					)}
				</Stack>
			)}
		</Box>
	);
}
