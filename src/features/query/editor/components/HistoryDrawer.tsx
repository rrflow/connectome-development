import { ActionIcon, Box, Divider, Group, Menu, Text } from "@mantine/core";
import { memo, useState } from "react";
import { iconDelete, iconDotsVertical, iconQuery, iconText } from "~/shared/assets/icons";
import { CodeBlock } from "~/shared/ui/code/CodeBlock";
import { useConfirmation } from "~/shared/ui/confirm/ConfirmationProvider";
import { ActionButton } from "~/shared/ui/controls/ActionButton";
import { useStable } from "~/shared/ui/hooks/useStable";
import { Icon } from "~/shared/ui/icon/Icon";
import { Spacer } from "~/shared/ui/layout/Spacer";
import type { HistoryQuery } from "~/shell/config/model/queries";
import { useConfigStore } from "~/shell/stores/config";
import { useQueryWorkspace, useWorkspaceConnection } from "../hooks/useQueryWorkspace";
import { RelativeTime } from "./controls/RelativeTime";
import { holds, SearchDrawer } from "./controls/SearchDrawer";

/** How much of a long query its row shows, in characters. */
const PREVIEW = 500;

const preview = (query: string) =>
	query.length > PREVIEW ? `${query.slice(0, PREVIEW)}...` : query;

interface HistoryRowProps {
	entry: HistoryQuery;
	onOpen: (query: string) => void;
	onReplace: (query: string) => void;
	onRemove: (id: string) => void;
}

/** Kept while the list is searched: colouring many queries again is slow. */
const HistoryRow = memo(function HistoryRow(props: HistoryRowProps) {
	const { entry, onOpen, onReplace, onRemove } = props;
	return (
		<Box>
			<Group
				h={28}
				gap="xs"
				wrap="nowrap"
			>
				<Text
					c="bright"
					style={{ flexShrink: 0 }}
				>
					<RelativeTime value={entry.timestamp} />
				</Text>
				{entry.origin && (
					<Text
						c="obsidian"
						truncate
					>
						from {entry.origin}
					</Text>
				)}
				<Spacer />
				<Menu position="right-start">
					<Menu.Target>
						<ActionIcon aria-label="History entry actions">
							<Icon path={iconDotsVertical} />
						</ActionIcon>
					</Menu.Target>
					<Menu.Dropdown>
						<Menu.Label>Open</Menu.Label>
						<Menu.Item
							leftSection={<Icon path={iconQuery} />}
							onClick={() => onOpen(entry.query)}
						>
							Open in new tab
						</Menu.Item>
						<Menu.Item
							leftSection={<Icon path={iconText} />}
							onClick={() => onReplace(entry.query)}
						>
							Open in current tab
						</Menu.Item>
						<Menu.Divider />
						<Menu.Item
							c="red"
							leftSection={
								<Icon
									path={iconDelete}
									c="red"
								/>
							}
							onClick={() => onRemove(entry.id)}
						>
							Remove from history
						</Menu.Item>
					</Menu.Dropdown>
				</Menu>
			</Group>
			<CodeBlock
				mt="xs"
				value={preview(entry.query)}
				lang="rrflowql"
			/>
			<Divider mt="md" />
		</Box>
	);
});

export interface HistoryDrawerProps {
	opened: boolean;
	onClose: () => void;
	/** Puts an earlier query in place of the open script. */
	onReplace: (query: string) => void;
}

/** What was run on this project, newest first. */
export function HistoryDrawer({ opened, onClose, onReplace }: HistoryDrawerProps) {
	const { addQueryTab, removeHistoryEntry, updateConnection } = useConfigStore.getState();
	const { connection } = useQueryWorkspace();
	const history = useWorkspaceConnection((entry) => entry?.queryHistory ?? []);
	const [search, setSearch] = useState("");
	const found = history.filter(({ query }) => holds(search, query)).toReversed();

	const clear = useConfirmation({
		title: "Clear this project's query history?",
		message: "The queries that were run cannot be brought back. Saved queries stay.",
		dismissText: "Keep it",
		confirmText: "Clear history",
		skippable: true,
		onConfirm: () => updateConnection({ id: connection, queryHistory: [] }),
	});

	const open = useStable((query: string) => {
		onClose();
		addQueryTab(connection, { type: "config", query });
	});
	const replace = useStable(onReplace);
	const remove = useStable((id: string) => removeHistoryEntry(connection, id));

	return (
		<SearchDrawer
			opened={opened}
			title="Query history"
			placeholder="Search history..."
			search={search}
			empty={found.length === 0}
			onSearch={setSearch}
			onClose={onClose}
			actions={
				<ActionButton
					label="Clear history"
					color="red"
					disabled={history.length === 0}
					onClick={() => clear()}
				>
					<Icon path={iconDelete} />
				</ActionButton>
			}
		>
			{found.map((entry) => (
				<HistoryRow
					key={entry.id}
					entry={entry}
					onOpen={open}
					onReplace={replace}
					onRemove={remove}
				/>
			))}
		</SearchDrawer>
	);
}
