import { Select, SimpleGrid, TextInput } from "@mantine/core";
import { isCanonicalId } from "~/rrflow/model";

/** Which record a write targets: its table and id, and for a relation its two ends. */
export interface RecordTarget {
	table: string;
	id: string;
	from: string;
	to: string;
}

export interface RecordTargetFieldsProps {
	value: RecordTarget;
	onChange: (next: Partial<RecordTarget>) => void;
	/** The tables a record can be written to. */
	tables: string[];
	relation: boolean;
	/** The record kinds the relation may start from and end at; empty means any. */
	ends: { from: string[]; to: string[] };
	/** An existing record keeps its table, id and ends. */
	locked: boolean;
}

/** The table, id and, for a relation, the from and to records a write targets. */
export function RecordTargetFields({
	value,
	onChange,
	tables,
	relation,
	ends,
	locked,
}: RecordTargetFieldsProps) {
	const idValid = value.id === "" || isCanonicalId(value.id);
	return (
		<>
			<SimpleGrid cols={2}>
				<Select
					data={tables}
					label="Table"
					value={value.table}
					disabled={locked}
					onChange={(table) => onChange({ table: table ?? "" })}
				/>
				<TextInput
					label="Id"
					value={value.id}
					spellCheck={false}
					disabled={locked}
					onChange={(event) => onChange({ id: event.currentTarget.value })}
					placeholder="Leave empty to generate"
					error={idValid ? undefined : "Lowercase letters, digits, '.', '-' or '_'"}
				/>
			</SimpleGrid>

			{relation && (
				<SimpleGrid cols={2}>
					{(
						[
							["From record", "from", ends.from],
							["To record", "to", ends.to],
						] as const
					).map(([label, end, kinds]) => (
						<TextInput
							key={end}
							label={label}
							description={
								kinds.length > 0 ? `Valid tables: ${kinds.join(", ")}` : undefined
							}
							placeholder="table:id"
							value={value[end]}
							spellCheck={false}
							ff="monospace"
							disabled={locked}
							onChange={(event) => onChange({ [end]: event.currentTarget.value })}
						/>
					))}
				</SimpleGrid>
			)}
		</>
	);
}
