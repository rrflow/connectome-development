import { Badge, Group, HoverCard, Text } from "@mantine/core";
import { words } from "~/features/knowledge/table-list/entries";
import type { TableDeclaration } from "~/rrflow/client/mutations";
import type { RrdQueryView, RrdSchemaView } from "~/rrflow/session";
import { formatCount } from "~/shared/lib/format";
import { RelationRules } from "./RelationRules";

export interface TableSummaryProps {
	table: TableDeclaration & { mode: string };
	schema: RrdSchemaView | undefined;
	view: RrdQueryView | undefined;
	/** The first row of the window `view` read. */
	offset: number;
}

/**
 * What the table is and what the last read saw: its model and mode, the
 * cursor and schema revision of the read, the keys it examined, whether the
 * engine's output limit cut it short, and, for a relation, what deleting a
 * connected record does.
 */
export function TableSummary({ table, schema, view, offset }: TableSummaryProps) {
	return (
		<Group
			gap="xs"
			wrap="nowrap"
		>
			<Badge variant="light">Model: {words(table.model)}</Badge>
			<Badge
				variant="light"
				color="gray"
			>
				Mode: {words(table.mode)}
			</Badge>
			{table.model === "graph_relation" && (
				<HoverCard
					width={420}
					withinPortal
				>
					<HoverCard.Target>
						<Badge
							variant="outline"
							style={{ cursor: "help" }}
						>
							Deletion rules
						</Badge>
					</HoverCard.Target>
					<HoverCard.Dropdown>
						<RelationRules
							schema={schema}
							table={table.name}
						/>
					</HoverCard.Dropdown>
				</HoverCard>
			)}
			{view && (
				<Text
					fz="xs"
					c="slate"
					truncate
					title={view.canonical_query}
				>
					Read at cursor {formatCount(view.known_at_cursor)}, schema revision{" "}
					{formatCount(view.schema_revision)}; {formatCount(view.keys_examined)} storage
					keys examined.
					{view.truncated &&
						` This read reached the engine's output limit after rows ${formatCount(offset + 1)} to ${formatCount(offset + view.returned_rows)}; the rest of this page is not shown.`}
				</Text>
			)}
		</Group>
	);
}
