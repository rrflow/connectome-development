import { Code, Modal, Stack, Text } from "@mantine/core";
import { QueryIndexList } from "~/features/knowledge/query-index/QueryIndexList";
import type { RrdSchemaView } from "~/rrflow/session";
import { formatCount } from "~/shared/lib/format";
import { useQueryIndexes } from "../hooks/useExplorerWorkspace";

export interface TableDefinitionProps {
	table: string | null;
	schema: RrdSchemaView | undefined;
	onClose: () => void;
}

/**
 * A table's entry in the schema registry, which is its whole definition, and
 * the query indexes the engine holds over it.
 */
export function TableDefinition({ table, schema, onClose }: TableDefinitionProps) {
	const entry = schema?.tables.find((candidate) => candidate.name === table);
	const indexes = useQueryIndexes();
	return (
		<Modal
			opened={table !== null}
			onClose={onClose}
			title={`Definition of ${table ?? ""}`}
			size="lg"
		>
			<Stack gap="sm">
				<Text
					fz="sm"
					c="slate"
				>
					As the schema registry holds it at revision{" "}
					{schema?.schema_revision === null || !schema
						? "none"
						: formatCount(schema.schema_revision)}
					, read at cursor {formatCount(schema?.known_at_cursor)}.
				</Text>
				<Code block>{JSON.stringify(entry ?? null, null, 2)}</Code>
				{entry && (
					<QueryIndexList
						table={entry}
						indexes={indexes.data}
						refusal={indexes.isError ? indexes.error.message : null}
					/>
				)}
			</Stack>
		</Modal>
	);
}
