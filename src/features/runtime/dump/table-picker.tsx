import { Checkbox, Group, ScrollArea, SimpleGrid, Text, TextInput } from "@mantine/core";
import { useState } from "react";
import { fuzzyMatch } from "~/shared/util/text/helpers";

/**
 * Which tables a save holds: a search over the table names, one checkbox per
 * table, and "Select all tables", which is half-ticked while only some are.
 */
export function TablePicker({
	tables,
	chosen,
	onChange,
}: {
	tables: string[];
	chosen: Set<string>;
	onChange: (next: Set<string>) => void;
}) {
	const [search, setSearch] = useState("");
	const shown = tables.filter((name) => fuzzyMatch(search, name));
	const every = chosen.size === tables.length && tables.length > 0;
	return (
		<>
			<Group
				justify="space-between"
				align="end"
			>
				<Checkbox
					label="Select all tables"
					checked={every}
					indeterminate={chosen.size > 0 && !every}
					onChange={() => onChange(every ? new Set() : new Set(tables))}
				/>
				<Text
					size="sm"
					c="dimmed"
				>
					{chosen.size} of {tables.length} selected
				</Text>
			</Group>
			<TextInput
				aria-label="Search tables"
				placeholder="Search tables"
				value={search}
				onChange={(event) => setSearch(event.currentTarget.value)}
			/>
			<ScrollArea.Autosize mah={220}>
				{shown.length === 0 ? (
					<Text
						size="sm"
						c="dimmed"
					>
						No tables matched your search
					</Text>
				) : (
					<SimpleGrid cols={{ base: 1, sm: 3 }}>
						{shown.map((name) => (
							<Checkbox
								key={name}
								label={name}
								checked={chosen.has(name)}
								onChange={(event) => {
									const next = new Set(chosen);
									if (event.currentTarget.checked) next.add(name);
									else next.delete(name);
									onChange(next);
								}}
							/>
						))}
					</SimpleGrid>
				)}
			</ScrollArea.Autosize>
		</>
	);
}
