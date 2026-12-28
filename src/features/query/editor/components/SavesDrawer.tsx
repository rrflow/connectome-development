import { Accordion, Badge, Button, Group, ScrollArea, Text } from "@mantine/core";
import { useContextMenu } from "mantine-contextmenu";
import { useState } from "react";
import { iconDelete, iconEdit, iconPlus, iconQuery, iconText } from "~/shared/assets/icons";
import { CodeBlock } from "~/shared/ui/code/CodeBlock";
import { useConfirmation } from "~/shared/ui/confirm/ConfirmationProvider";
import { ActionButton } from "~/shared/ui/controls/ActionButton";
import { RowActions } from "~/shared/ui/controls/RowActions";
import { Icon } from "~/shared/ui/icon/Icon";
import type { SavedQuery } from "~/shell/config/model/queries";
import { useSavedQueryTags } from "~/shell/connections/connections";
import { useConfigStore } from "~/shell/stores/config";
import { useQueryWorkspace } from "../hooks/useQueryWorkspace";
import { holds, SearchDrawer } from "./controls/SearchDrawer";
import classes from "./SavesDrawer.module.scss";

export interface SavesDrawerProps {
	opened: boolean;
	onClose: () => void;
	/** Puts a saved query in place of the open script. */
	onReplace: (query: string) => void;
	onSaveQuery: () => void;
	onEditQuery: (query: SavedQuery) => void;
}

/** Narrows the list to one label. */
const Labels = (props: {
	labels: string[];
	chosen: string | undefined;
	onChoose: (label: string | undefined) => void;
}) => (
	<ScrollArea
		scrollbars="x"
		type="scroll"
	>
		<Group
			gap={6}
			pb="sm"
			wrap="nowrap"
		>
			{[undefined, ...props.labels].map((label) => (
				<Button
					key={label ?? ""}
					size="xs"
					aria-pressed={label === props.chosen}
					variant={label === props.chosen ? "filled" : "subtle"}
					onClick={() => props.onChoose(label)}
				>
					{label ?? "All queries"}
				</Button>
			))}
		</Group>
	</ScrollArea>
);

/** The queries a person kept, to open, change or delete. */
export function SavesDrawer(props: SavesDrawerProps) {
	const { opened, onClose, onReplace, onSaveQuery, onEditQuery } = props;
	const { addQueryTab, removeSavedQuery } = useConfigStore.getState();
	const { connection } = useQueryWorkspace();
	const { showContextMenu } = useContextMenu();
	const saved = useConfigStore((state) => state.savedQueries);
	const labels = useSavedQueryTags();
	const [search, setSearch] = useState("");
	const [wanted, setWanted] = useState<string>();
	// A label goes with the last query that had it.
	const label = wanted !== undefined && labels.includes(wanted) ? wanted : undefined;
	const found = saved.filter(
		({ name, query, tags }) =>
			holds(search, name, query) && (label === undefined || tags.includes(label)),
	);

	const open = ({ name, query }: SavedQuery) => {
		onClose();
		addQueryTab(connection, { type: "config", name, query });
	};

	const remove = useConfirmation<SavedQuery>({
		title: "Delete this saved query?",
		message: ({ name }) => `"${name}" cannot be brought back once it is deleted.`,
		dismissText: "Keep it",
		confirmText: "Delete query",
		skippable: true,
		onConfirm: ({ id }) => removeSavedQuery(id),
	});

	const menu = (entry: SavedQuery) =>
		showContextMenu([
			{
				key: "open",
				title: "Open in new tab",
				icon: <Icon path={iconQuery} />,
				onClick: () => open(entry),
			},
			{
				key: "replace",
				title: "Open in current tab",
				icon: <Icon path={iconText} />,
				onClick: () => onReplace(entry.query),
			},
			{
				key: "edit",
				title: "Edit query",
				icon: <Icon path={iconEdit} />,
				onClick: () => onEditQuery(entry),
			},
			{
				key: "delete",
				title: "Delete query",
				color: "red",
				icon: <Icon path={iconDelete} />,
				onClick: () => remove(entry),
			},
		]);

	return (
		<SearchDrawer
			opened={opened}
			title="Saved queries"
			placeholder="Search saved queries..."
			search={search}
			empty={found.length === 0}
			onSearch={setSearch}
			onClose={onClose}
			actions={
				<ActionButton
					label="Save current query"
					onClick={onSaveQuery}
				>
					<Icon path={iconPlus} />
				</ActionButton>
			}
		>
			{labels.length > 0 && (
				<Labels
					labels={labels}
					chosen={label}
					onChoose={setWanted}
				/>
			)}
			<Accordion classNames={{ content: classes.content, label: classes.label }}>
				{found.map((entry) => (
					<Accordion.Item
						key={entry.id}
						value={entry.id}
						className={classes.query}
						onContextMenu={menu(entry)}
					>
						<RowActions
							actions={
								<ActionButton
									variant="gradient"
									className={classes.open}
									label="Open in new tab"
									onClick={() => open(entry)}
								>
									<Icon path={iconQuery} />
								</ActionButton>
							}
						>
							<Accordion.Control pl="sm">
								<Text
									c="rrflow.4"
									fw={600}
									lh="46px"
									pr={72}
									truncate
								>
									{entry.name}
								</Text>
							</Accordion.Control>
						</RowActions>
						<Accordion.Panel px={4}>
							<CodeBlock
								value={entry.query}
								lang="rrflowql"
							/>
							<Group
								mt="sm"
								gap="xs"
							>
								{entry.tags.map((tag) => (
									<Badge
										key={tag}
										size="xs"
										radius="sm"
									>
										{tag}
									</Badge>
								))}
							</Group>
						</Accordion.Panel>
					</Accordion.Item>
				))}
			</Accordion>
		</SearchDrawer>
	);
}
