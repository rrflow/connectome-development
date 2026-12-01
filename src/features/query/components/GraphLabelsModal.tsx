import { Button, Combobox, Group, Paper, Stack, TagsInput, Text, useCombobox } from "@mantine/core";
import { useInputState } from "@mantine/hooks";
import { openModal } from "@mantine/modals";
import { useMemo } from "react";
import { ActionButton } from "~/components/ActionButton";
import { Icon } from "~/components/Icon";
import { PrimaryTitle } from "~/components/PrimaryTitle";
import { useStable } from "~/hooks/state/stable";
import { useIsLight } from "~/hooks/ui/theme";
import type { RrdDatabaseView } from "~/rrflow/session";
import { iconClose, iconPlus, iconSearch, iconTable } from "~/shared/assets/icons";
import { fuzzyMatch } from "~/shared/util/text/helpers";
import { useConfigStore } from "~/shell/stores/config";

/** A record kind that can be labelled, with the properties its records carry. */
interface LabelKind {
	name: string;
	fields: string[];
}

/** The engine's record kinds, with the properties seen on their records. */
function labelKinds(schema: RrdDatabaseView | null | undefined): LabelKind[] {
	if (!schema) return [];
	return schema.tables
		.filter((table) => table.model !== "graph_relation")
		.map((table) => {
			const fields = new Set<string>();
			for (const node of schema.graph.nodes) {
				if (node.kind === table.name) {
					for (const name of Object.keys(node.properties)) fields.add(name);
				}
			}
			return { name: table.name, fields: [...fields].sort() };
		});
}

/** Opens the editor of which properties label each kind's records in the result graph. */
export function openGraphLabelEditorModal(
	connection: string,
	schema: RrdDatabaseView | null | undefined,
	callback: () => void,
) {
	openModal({
		title: <PrimaryTitle fz={24}>Graph labels</PrimaryTitle>,
		withCloseButton: true,
		onClose: callback,
		children: (
			<GraphLabelEditor
				connection={connection}
				kinds={labelKinds(schema)}
			/>
		),
	});
}

function GraphLabelEditor({ connection, kinds }: { connection: string; kinds: LabelKind[] }) {
	const isLight = useIsLight();
	const { updateConnection } = useConfigStore.getState();
	const [search, setSearch] = useInputState("");
	const mapping = useConfigStore(
		(state) => state.connections.find((entry) => entry.id === connection)?.graphLabels ?? {},
	);
	const id = connection;

	const unmappedTables = useMemo(() => {
		return kinds.filter((kind) => !(kind.name in mapping) && fuzzyMatch(search, kind.name));
	}, [kinds, mapping, search]);

	const mappedTables = useMemo(() => {
		return Object.entries(mapping)
			.map(([table, labels]) => {
				const fields = kinds.find((kind) => kind.name === table)?.fields ?? [];

				return {
					table,
					labels,
					fields,
				};
			})
			.sort((a, b) => a.table.localeCompare(b.table));
	}, [mapping, kinds]);

	const combobox = useCombobox({
		onDropdownClose: () => {
			combobox.resetSelectedOption();
			combobox.focusTarget();
			setSearch("");
		},
		onDropdownOpen: () => {
			combobox.focusSearchInput();
		},
	});

	const addLabelMapping = useStable((table: string) => {
		updateConnection({
			id,
			graphLabels: {
				...mapping,
				[table]: [],
			},
		});
	});

	const removeLabelMapping = useStable((table: string) => {
		const { [table]: _, ...rest } = mapping;

		updateConnection({
			id,
			graphLabels: rest,
		});
	});

	return (
		<>
			<Text>
				Choose one or more properties for each record kind to label its records in the
				result graph. These properties are used for all queries in the active connection.
			</Text>
			<Stack mt="xl">
				{mappedTables.length === 0 ? (
					<Text c="obsidian">No label mappings defined yet</Text>
				) : (
					mappedTables.map(({ table, labels, fields }, i) => (
						<Paper
							key={i}
							p="md"
							bg={isLight ? "obsidian.0" : "obsidian.7"}
						>
							<Group>
								<Icon path={iconTable} />
								<Text
									flex={1}
									c="bright"
									fw={500}
									fz="lg"
									truncate
								>
									{table}
								</Text>
								<ActionButton
									label={"Close"}
									onClick={() => removeLabelMapping(table)}
								>
									<Icon path={iconClose} />
								</ActionButton>
							</Group>
							<TagsInput
								mt="md"
								placeholder="Enter property name..."
								value={labels}
								splitChars={[",", " ", "|"]}
								acceptValueOnBlur
								data={fields}
								onRemove={(value) => {
									updateConnection({
										id,
										graphLabels: {
											...mapping,
											[table]: labels.toSpliced(labels.indexOf(value), 1),
										},
									});
								}}
								onChange={(value) => {
									updateConnection({
										id,
										graphLabels: {
											...mapping,
											[table]: value,
										},
									});
								}}
							/>
						</Paper>
					))
				)}
			</Stack>
			<Combobox
				store={combobox}
				position="bottom-start"
				onOptionSubmit={(table) => {
					combobox.closeDropdown();
					addLabelMapping(table);
				}}
			>
				<Combobox.Target withAriaAttributes={false}>
					<Button
						mt="xl"
						size="xs"
						fullWidth
						variant="gradient"
						rightSection={<Icon path={iconPlus} />}
						onClick={() => combobox.toggleDropdown()}
					>
						Add label mapping
					</Button>
				</Combobox.Target>

				<Combobox.Dropdown>
					<Combobox.Search
						value={search}
						onChange={(event) => setSearch(event.currentTarget.value)}
						placeholder="Search record kinds"
						leftSection={<Icon path={iconSearch} />}
					/>
					<Combobox.Options>
						{unmappedTables.length === 0 ? (
							<Combobox.Empty>No record kinds found</Combobox.Empty>
						) : (
							unmappedTables.map((table) => (
								<Combobox.Option
									key={table.name}
									value={table.name}
								>
									{table.name}
								</Combobox.Option>
							))
						)}
					</Combobox.Options>
				</Combobox.Dropdown>
			</Combobox>
		</>
	);
}
