import { Stack, Text } from "@mantine/core";
import { propertyRows, type SchemaNode, type SchemaTable, shapesOf } from "./schema-graph";

/** Properties a node's hover card lists before it points to the table's definition. */
const HOVER_FIELDS = 8;

/**
 * The card shown while the pointer rests on a schema diagram node: the
 * table's model and mode, a relation's ends, and its declared properties with
 * their types, up to a handful.
 */
export function SchemaHover({
	id,
	node,
	table,
}: {
	id: string;
	node: SchemaNode | undefined;
	table: SchemaTable | undefined;
}) {
	const fields = table ? propertyRows(table) : [];
	const relation = table ? shapesOf(table).relation : undefined;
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
			{relation && (
				<Text fz="xs">
					From {(relation.from ?? []).join(", ") || "any kind"} to{" "}
					{(relation.to ?? []).join(", ") || "any kind"}
				</Text>
			)}
			{table &&
				(fields.length === 0 ? (
					<Text
						fz="xs"
						c="slate"
					>
						No declared properties.
					</Text>
				) : (
					<Stack gap={0}>
						{fields.slice(0, HOVER_FIELDS).map((field) => (
							<Text
								key={`${field.source}:${field.name}`}
								fz="xs"
								ff="mono"
							>
								{field.name}: {field.value_type}
								{field.required ? " (required)" : ""}
							</Text>
						))}
						{fields.length > HOVER_FIELDS && (
							<Text
								fz="xs"
								c="slate"
							>
								and {fields.length - HOVER_FIELDS} more; click the table to read
								them all
							</Text>
						)}
					</Stack>
				))}
		</Stack>
	);
}
