import { Badge, Divider, ScrollArea, Stack } from "@mantine/core";
import { adapter } from "~/adapter";
import { DesktopAdapter } from "~/adapter/desktop";
import { ActionButton } from "~/components/ActionButton";
import { Entry } from "~/components/Entry";
import { Icon } from "~/components/Icon";
import { ContentPane } from "~/components/Pane";
import { Sortable } from "~/features/query/components/controls/Sortable";
import { useIntent } from "~/hooks/app/routing";
import { useStable } from "~/hooks/state/stable";
import {
	iconChevronLeft,
	iconChevronRight,
	iconHistory,
	iconList,
	iconPlus,
	iconStar,
} from "~/shared/assets/icons";
import type { QueryTab } from "~/shared/types";
import { useConfigStore } from "~/shell/stores/config";
import { useQueryStore } from "~/stores/query";
import { useQueryWorkspace, useWorkspaceConnection } from "../hooks/useQueryWorkspace";
import { stopFollowing } from "../services/execute";
import { useLiveTabs, useQueryResults } from "../state/results";
import { TabEntry } from "./TabEntry";
import classes from "./TabsPane.module.scss";

export interface TabsPaneProps {
	openHistory: () => void;
	openSaved: () => void;
}

export function TabsPane(props: TabsPaneProps) {
	const { removeQueryState } = useQueryStore.getState();
	const { updateConnection, addQueryTab, removeQueryTab, setActiveQueryTab } =
		useConfigStore.getState();

	const { connection, client } = useQueryWorkspace();
	const [activeQuery, queries] = useWorkspaceConnection((c) => [
		c?.activeQuery ?? "",
		c?.queries ?? [],
	]);
	const liveTabs = useLiveTabs();

	const newTab = useStable(() => {
		if (!connection) return;

		addQueryTab(connection, { type: "config" });
	});

	const removeTab = useStable((id: string) => {
		if (!connection) return;

		removeQueryTab(connection, id);
		stopFollowing(client, id);
		useQueryResults.getState().clear(id);
		removeQueryState(id);

		if (adapter instanceof DesktopAdapter) {
			adapter.pruneQueryFiles();
		}

		if (queries.length === 1) {
			newTab();
		}
	});

	const saveQueryOrder = useStable((queries: QueryTab[]) => {
		if (!connection) return;

		updateConnection({
			id: connection,
			queries,
		});
	});

	const closeQueryList = useStable(() => {
		if (!connection) return;

		updateConnection({
			id: connection,
			queryTabList: false,
		});
	});

	const handleActivate = useStable((id: string) => {
		if (!connection) return;

		setActiveQueryTab(connection, id);
	});

	useIntent("new-query", newTab);

	useIntent("close-query", () => {
		if (activeQuery) {
			removeTab(activeQuery);
		}
	});

	return (
		<ContentPane
			icon={iconList}
			title="Queries"
			style={{ flexShrink: 0 }}
			infoSection={
				<Badge
					bg="var(--mantine-color-body)"
					radius="sm"
					c="inherit"
				>
					{queries.length}
				</Badge>
			}
			rightSection={
				<>
					<ActionButton
						label="Hide queries"
						onClick={closeQueryList}
					>
						<Icon path={iconChevronLeft} />
					</ActionButton>
					<ActionButton
						label="New query"
						onClick={newTab}
					>
						<Icon path={iconPlus} />
					</ActionButton>
				</>
			}
		>
			<Stack
				pos="absolute"
				top={0}
				left={12}
				right={12}
				bottom={12}
				gap={0}
			>
				<ScrollArea
					flex={1}
					classNames={{
						viewport: classes.scroller,
					}}
				>
					<Stack
						gap="xs"
						pb="md"
					>
						<Sortable
							items={queries}
							direction="vertical"
							constraint={{ distance: 10 }}
							onSorted={saveQueryOrder}
						>
							{({ item: query, handleProps, isDragging }) => {
								const isActive = query.id === activeQuery;
								const isLive = liveTabs.has(query.id);

								return (
									<TabEntry
										key={query.id}
										query={query}
										queries={queries}
										isActive={isActive}
										isLive={isLive}
										isDragging={isDragging}
										onActivate={handleActivate}
										onRemoveQuery={removeTab}
										{...handleProps}
									/>
								);
							}}
						</Sortable>
					</Stack>
				</ScrollArea>
				<Divider my="xs" />
				<Entry
					leftSection={<Icon path={iconStar} />}
					rightSection={<Icon path={iconChevronRight} />}
					onClick={props.openSaved}
				>
					Saved queries
				</Entry>
				<Entry
					leftSection={<Icon path={iconHistory} />}
					rightSection={<Icon path={iconChevronRight} />}
					onClick={props.openHistory}
				>
					Query history
				</Entry>
			</Stack>
		</ContentPane>
	);
}
