import { Accordion, Badge, Button, Group, ScrollArea, Text } from "@mantine/core";
import { useContextMenu } from "mantine-contextmenu";
import { useState } from "react";
import { CodeBlock } from "~/components/CodeBlock";
import { iconDelete, iconEdit, iconPlus, iconQuery, iconText } from "~/shared/assets/icons";
import { ActionButton } from "~/shared/ui/controls/ActionButton";
import { Icon } from "~/shared/ui/icon/Icon";
import { Spacer } from "~/shared/ui/layout/Spacer";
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
				onClick: () => removeSavedQuery(entry.id),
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
						<Accordion.Control pl="sm">
							<Group
								gap="sm"
								mr="md"
								h={46}
								wrap="nowrap"
							>
								<Text
									c="rrflow.4"
									fw={600}
									truncate
								>
									{entry.name}
								</Text>
								<Spacer />
								<ActionButton
									component="div"
									variant="gradient"
									className={classes.open}
									label="Open in new tab"
									onClick={(event: React.MouseEvent) => {
										event.stopPropagation();
										open(entry);
									}}
								>
									<Icon path={iconQuery} />
								</ActionButton>
							</Group>
						</Accordion.Control>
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
