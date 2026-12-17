import { Group, Paper, Select, Stack, TagsInput, Text } from "@mantine/core";
import { openModal } from "@mantine/modals";
import type { RrdDatabaseView } from "~/rrflow/session";
import { iconClose, iconPlus, iconTable } from "~/shared/assets/icons";
import { ActionButton } from "~/shared/ui/controls/ActionButton";
import { Icon } from "~/shared/ui/icon/Icon";
import { PrimaryTitle } from "~/shared/ui/text/PrimaryTitle";
import { useConfigStore } from "~/shell/stores/config";

/** Each record kind of the engine, with the properties seen on its records. */
function recordKinds(schema: RrdDatabaseView | null | undefined): Map<string, string[]> {
	const kinds = (schema?.tables ?? []).filter(({ model }) => model !== "graph_relation");
	return new Map(
		kinds.map(({ name }) => {
			const records = (schema?.graph.nodes ?? []).filter(({ kind }) => kind === name);
			const seen = new Set(records.flatMap(({ properties }) => Object.keys(properties)));
			return [name, [...seen].sort()];
		}),
	);
}

type Labels = Record<string, string[]>;

function GraphLabels(props: { connection: string; kinds: Map<string, string[]> }) {
	const { connection, kinds } = props;
	const labels = useConfigStore(
		(state) => state.connections.find(({ id }) => id === connection)?.graphLabels,
	);
	const labelled = Object.entries(labels ?? {}).sort(([a], [b]) => a.localeCompare(b));
	const left = [...kinds.keys()].filter((kind) => !labels?.[kind]);
	const keep = (graphLabels: Labels) =>
		useConfigStore.getState().updateConnection({ id: connection, graphLabels });

	const remove = (kind: string) => {
		const { [kind]: _, ...others } = labels ?? {};
		keep(others);
	};

	return (
		<Stack>
			<Text>
				The properties that name each kind's records in the result graph, for every query on
				this connection.
			</Text>
			{labelled.length === 0 && <Text c="obsidian">No label mappings defined yet</Text>}
			{labelled.map(([kind, properties]) => (
				<Paper
					key={kind}
					withBorder
					p="md"
				>
					<Group
						mb="sm"
						wrap="nowrap"
					>
						<Icon path={iconTable} />
						<Text
							flex={1}
							c="bright"
							fw={500}
							fz="lg"
							truncate
						>
							{kind}
						</Text>
						<ActionButton
							label={`Remove the labels of ${kind}`}
							onClick={() => remove(kind)}
						>
							<Icon path={iconClose} />
						</ActionButton>
					</Group>
					<TagsInput
						aria-label={`Properties that label ${kind}`}
						placeholder="Enter property name..."
						data={kinds.get(kind) ?? []}
						value={properties}
						splitChars={[",", " ", "|"]}
						acceptValueOnBlur
						onChange={(chosen) => keep({ ...labels, [kind]: chosen })}
					/>
				</Paper>
			))}
			<Select
				searchable
				aria-label="Add label mapping"
				placeholder="Add label mapping"
				leftSection={<Icon path={iconPlus} />}
				nothingFoundMessage="No record kinds found"
				data={left}
				// Always ready for the next one.
				value={null}
				onChange={(kind) => {
					if (kind) keep({ ...labels, [kind]: [] });
				}}
			/>
		</Stack>
	);
}

/** Opens the editor of which properties label each kind's records in the result graph. */
export const openGraphLabelEditorModal = (
	connection: string,
	schema: RrdDatabaseView | null | undefined,
) =>
	openModal({
		title: <PrimaryTitle fz={24}>Graph labels</PrimaryTitle>,
		withCloseButton: true,
		children: (
			<GraphLabels
				connection={connection}
				kinds={recordKinds(schema)}
			/>
		),
	});
