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
	/** Whether a record already has the id. */
	taken: boolean;
	/** An existing record keeps its table, id and ends. */
	locked: boolean;
}

const ENDS = [
	["from", "From record"],
	["to", "To record"],
] as const;

function idProblem(id: string, taken: boolean): string | undefined {
	if (id !== "" && !isCanonicalId(id)) return "Lowercase letters, digits, '.', '-' or '_'";
	return taken ? "A record has this id. Edit that record, or choose another id." : undefined;
}

/** The table, id and, for a relation, the from and to records a write targets. */
export function RecordTargetFields(props: RecordTargetFieldsProps) {
	const { value, onChange, tables, relation, ends, taken, locked } = props;
	return (
		<>
			<SimpleGrid cols={2}>
				<Select
					label="Table"
					data={tables}
					allowDeselect={false}
					disabled={locked}
					value={value.table}
					onChange={(table) => table && onChange({ table })}
				/>
				<TextInput
					label="Id"
					placeholder="Leave empty to generate"
					spellCheck={false}
					disabled={locked}
					value={value.id}
					error={idProblem(value.id, taken)}
					onChange={(event) => onChange({ id: event.currentTarget.value })}
				/>
			</SimpleGrid>
			{relation && (
				<SimpleGrid cols={2}>
					{ENDS.map(([end, label]) => (
						<TextInput
							key={end}
							label={label}
							description={
								ends[end].length > 0 && `Valid tables: ${ends[end].join(", ")}`
							}
							placeholder="table:id"
							ff="monospace"
							spellCheck={false}
							disabled={locked}
							value={value[end]}
							onChange={(event) => onChange({ [end]: event.currentTarget.value })}
						/>
					))}
				</SimpleGrid>
			)}
		</>
	);
}
