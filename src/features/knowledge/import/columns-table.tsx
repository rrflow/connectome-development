import { Checkbox, Select, Table, Text, TextInput } from "@mantine/core";
import { type QueryValueType, VALUE_TYPES } from "~/rrflow/model";
import type { SourceRow } from "./plan";

/**
 * One row per source column other than the id: whether it is written, the
 * property name it is written as (blank keeps the column's own name), its
 * value type and the first row's cell.
 */
export function ColumnsTable({
	columns,
	firstRow,
	chosen,
	onChosen,
	types,
	onTypes,
	names,
	onNames,
}: {
	columns: string[];
	firstRow: SourceRow | undefined;
	chosen: Set<string>;
	onChosen: (next: Set<string>) => void;
	types: Record<string, QueryValueType>;
	onTypes: (next: Record<string, QueryValueType>) => void;
	names: Record<string, string>;
	onNames: (next: Record<string, string>) => void;
}) {
	return (
		<Table withTableBorder>
			<Table.Thead>
				<Table.Tr>
					<Table.Th>Write</Table.Th>
					<Table.Th>Column</Table.Th>
					<Table.Th>Write as</Table.Th>
					<Table.Th>Type</Table.Th>
					<Table.Th>First row</Table.Th>
				</Table.Tr>
			</Table.Thead>
			<Table.Tbody>
				{columns.map((column) => (
					<Table.Tr key={column}>
						<Table.Td>
							<Checkbox
								aria-label={`Write ${column}`}
								checked={chosen.has(column)}
								onChange={(event) => {
									const next = new Set(chosen);
									if (event.currentTarget.checked) next.add(column);
									else next.delete(column);
									onChosen(next);
								}}
							/>
						</Table.Td>
						<Table.Td>{column}</Table.Td>
						<Table.Td>
							<TextInput
								size="xs"
								aria-label={`Property name for ${column}`}
								placeholder={column}
								disabled={!chosen.has(column)}
								value={names[column] ?? ""}
								onChange={(event) =>
									onNames({ ...names, [column]: event.currentTarget.value })
								}
							/>
						</Table.Td>
						<Table.Td>
							<Select
								size="xs"
								aria-label={`Type of ${column}`}
								data={[...VALUE_TYPES]}
								value={types[column] ?? "string"}
								onChange={(v) =>
									onTypes({
										...types,
										[column]: (v ?? "string") as QueryValueType,
									})
								}
							/>
						</Table.Td>
						<Table.Td>
							<Text
								size="sm"
								lineClamp={1}
							>
								{JSON.stringify(firstRow?.[column] ?? null)}
							</Text>
						</Table.Td>
					</Table.Tr>
				))}
			</Table.Tbody>
		</Table>
	);
}
