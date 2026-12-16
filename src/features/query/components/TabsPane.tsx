import { Badge, Divider, ScrollArea, Stack } from "@mantine/core";
import { adapter } from "~/adapter";
import { DesktopAdapter } from "~/adapter/desktop";
import { ActionButton } from "~/components/ActionButton";
import { Entry } from "~/components/Entry";
import { Icon } from "~/components/Icon";
import { ContentPane } from "~/components/Pane";
import { useIntent } from "~/hooks/app/routing";
import {
	iconChevronLeft,
	iconChevronRight,
	iconHistory,
	iconList,
	iconPlus,
	iconStar,
} from "~/shared/assets/icons";
import { useConfigStore } from "~/shell/stores/config";
import { useQueryStore } from "~/stores/query";
import { useQueryWorkspace, useWorkspaceConnection } from "../hooks/useQueryWorkspace";
import { stopFollowing } from "../services/execute";
import { useLiveTabs, useQueryResults } from "../state/results";
import { SortableList } from "./controls/SortableList";
import { TabEntry } from "./TabEntry";
import classes from "./TabsPane.module.scss";

/** Opens, closes and orders the tabs of the workspace's connection. */
function useTabs() {
	const { updateConnection, addQueryTab, removeQueryTab, setActiveQueryTab } =
		useConfigStore.getState();
	const { connection, client } = useQueryWorkspace();
	const [active, tabs] = useWorkspaceConnection((entry) => [
		entry?.activeQuery ?? "",
		entry?.queries ?? [],
	]);

	const add = () => addQueryTab(connection, { type: "config" });

	/** Closes tabs with all that is kept of them; the last one leaves an empty one. */
	const close = (ids: string[]) => {
		for (const id of ids) {
			removeQueryTab(connection, id);
			stopFollowing(client, id);
			useQueryResults.getState().clear(id);
			useQueryStore.getState().removeQueryState(id);
		}
		if (adapter instanceof DesktopAdapter) adapter.pruneQueryFiles();
		if (tabs.every(({ id }) => ids.includes(id))) add();
	};

	return {
		active,
		tabs,
		add,
		close,
		open: (id: string) => setActiveQueryTab(connection, id),
		order: (queries: typeof tabs) => updateConnection({ id: connection, queries }),
		hide: () => updateConnection({ id: connection, queryTabList: false }),
	};
}

/** The open queries, and the way to those saved and those run before. */
export function TabsPane(props: { onHistory: () => void; onSaved: () => void }) {
	const { active, tabs, add, close, open, order, hide } = useTabs();
	const live = useLiveTabs();

	useIntent("new-query", add);
	useIntent("close-query", () => {
		if (active) close([active]);
	});

	return (
		<ContentPane
			icon={iconList}
			title="Queries"
			infoSection={<Badge color="slate">{tabs.length}</Badge>}
			rightSection={
				<>
					<ActionButton
						label="Hide queries"
						onClick={hide}
					>
						<Icon path={iconChevronLeft} />
					</ActionButton>
					<ActionButton
						label="New query"
						onClick={add}
					>
						<Icon path={iconPlus} />
					</ActionButton>
				</>
			}
		>
			<Stack
				pos="absolute"
				inset="0 12px 12px"
				gap={0}
			>
				<ScrollArea
					flex={1}
					classNames={{ viewport: classes.viewport }}
				>
					<Stack
						gap="xs"
						pb="md"
					>
						<SortableList
							items={tabs}
							onSorted={order}
						>
							{(tab, drag) => (
								<TabEntry
									tab={tab}
									tabs={tabs}
									isActive={tab.id === active}
									isLive={live.has(tab.id)}
									drag={drag}
									onOpen={() => open(tab.id)}
									onClose={close}
								/>
							)}
						</SortableList>
					</Stack>
				</ScrollArea>
				<Divider my="xs" />
				{[
					{ name: "Saved queries", icon: iconStar, run: props.onSaved },
					{ name: "Query history", icon: iconHistory, run: props.onHistory },
				].map(({ name, icon, run }) => (
					<Entry
						key={name}
						leftSection={<Icon path={icon} />}
						rightSection={<Icon path={iconChevronRight} />}
						onClick={run}
					>
						{name}
					</Entry>
				))}
			</Stack>
		</ContentPane>
	);
}
