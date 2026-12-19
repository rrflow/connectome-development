import { Button, Checkbox, Select, Table, TextInput } from "@mantine/core";
import {
	FIELD_TYPES,
	type FieldDraft,
	type FieldType,
	type TableDraft,
	takesUnique,
} from "./program";

/** The fields a table declares, each edited in its own row. */
export function FieldsTable({
	draft,
	onFields,
}: {
	draft: TableDraft;
	onFields: (fields: FieldDraft[]) => void;
}) {
	const setField = (index: number, change: Partial<FieldDraft>) =>
		onFields(draft.fields.map((field, at) => (at === index ? { ...field, ...change } : field)));
	return (
		<Table>
			<Table.Thead>
				<Table.Tr>
					<Table.Th>Field</Table.Th>
					<Table.Th>Type</Table.Th>
					<Table.Th>Required</Table.Th>
					<Table.Th>Unique</Table.Th>
					<Table.Th />
				</Table.Tr>
			</Table.Thead>
			<Table.Tbody>
				{draft.fields.map((field, index) => (
					<Table.Tr key={index}>
						<Table.Td>
							<TextInput
								aria-label="Field name"
								value={field.name}
								onChange={(event) =>
									setField(index, {
										name: event.currentTarget.value,
									})
								}
							/>
						</Table.Td>
						<Table.Td>
							<Select
								aria-label="Field type"
								data={[...FIELD_TYPES]}
								value={field.type}
								allowDeselect={false}
								onChange={(value) =>
									value && setField(index, { type: value as FieldType })
								}
							/>
						</Table.Td>
						<Table.Td>
							<Checkbox
								aria-label="Required"
								checked={field.required}
								onChange={(event) =>
									setField(index, {
										required: event.currentTarget.checked,
									})
								}
							/>
						</Table.Td>
						<Table.Td>
							<Checkbox
								aria-label="Unique"
								disabled={!takesUnique(draft)}
								checked={field.unique && takesUnique(draft)}
								onChange={(event) =>
									setField(index, {
										unique: event.currentTarget.checked,
									})
								}
							/>
						</Table.Td>
						<Table.Td>
							<Button
								variant="subtle"
								color="red"
								size="xs"
								onClick={() =>
									onFields(draft.fields.filter((_, at) => at !== index))
								}
							>
								Remove
							</Button>
						</Table.Td>
					</Table.Tr>
				))}
			</Table.Tbody>
		</Table>
	);
}
