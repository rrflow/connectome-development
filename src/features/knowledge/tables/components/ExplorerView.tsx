import { Box, Button } from "@mantine/core";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Panel, PanelGroup } from "react-resizable-panels";
import { DropTableModal } from "~/features/knowledge/change/DropTableModal";
import { tableEntry } from "~/features/knowledge/table-list/entries";
import { TablesPane } from "~/features/knowledge/table-list/TablesPane";
import { writeFamily } from "~/rrflow/client/mutations";
import { schemaQueryKey } from "~/rrflow/client/schema-views";
import { iconDownload, iconExplorer } from "~/shared/assets/icons";
import { useFillHeight } from "~/shared/ui/hooks/useFillHeight";
import { usePanelMinSize } from "~/shared/ui/hooks/usePanelMinSize";
import { Icon } from "~/shared/ui/icon/Icon";
import { PanelDragger } from "~/shared/ui/layout/ContentPane";
import { RecordsChangedEvent } from "~/shell/intents/events";
import { useIntent } from "~/shell/intents/useIntent";
import { useConfigStore } from "~/shell/stores/config";
import {
	ExplorerContext,
	type ExplorerWorkspace,
	useExplorerWorkspace,
	useSchema,
} from "../hooks/useExplorerWorkspace";
import { useRecordActions } from "../hooks/useRecordActions";
import { useTableMenu } from "../hooks/useTableMenu";
import { ExplorerIntroduction } from "./ExplorerIntroduction";
import { ExplorerPane } from "./ExplorerPane";
import { TableDefinition } from "./TableDefinition";

/** The narrowest the list of tables gets, in pixels, and the widest, in percent. */
const LIST_WIDTH = 275;
const LIST_SHARE = 35;

/** The Explorer over one project's engine session: its tables, and the records of the one chosen. */
export const ExplorerView = ({ workspace }: { workspace: ExplorerWorkspace }) => (
	<ExplorerContext.Provider value={workspace}>
		<Explorer />
	</ExplorerContext.Provider>
);

function Explorer() {
	const { connection, open, client, sessionKey } = useExplorerWorkspace();
	const cache = useQueryClient();
	const schema = useSchema();
	const actions = useRecordActions();
	const kept = useConfigStore((state) => state.connections.find(({ id }) => id === connection));
	const [opened, setOpened] = useState<string>();
	const [defined, setDefined] = useState<string | null>(null);
	const [dropping, setDropping] = useState<string | null>(null);
	const [filled, height] = useFillHeight<HTMLDivElement>();
	const [narrowest, group] = usePanelMinSize(LIST_WIDTH);

	const tables = useMemo(() => schema.data?.tables ?? [], [schema.data]);
	const entries = useMemo(() => tables.map(tableEntry), [tables]);
	const table = tables.find(({ name }) => name === opened);
	const example = tables.find(({ model }) => writeFamily(model) === "record");
	const listed = kept?.explorerTableList !== false;
	const menu = useTableMenu({
		tables,
		actions,
		onOpen: setOpened,
		onDefinition: setDefined,
		onDrop: setDropping,
	});

	useIntent("explore-table", ({ table }) => setOpened(table));

	const dropped = () => {
		if (dropping === opened) setOpened(undefined);
		setDropping(null);
		void cache.invalidateQueries({ queryKey: schemaQueryKey(sessionKey) });
		RecordsChangedEvent.dispatch(null);
	};
	const { updateConnection, toggleTablePin } = useConfigStore.getState();

	let emptyText = "No tables found";
	if (schema.isPending) emptyText = "Reading the schema…";
	if (schema.isError) emptyText = "The schema could not be read";

	return (
		<>
			<Box
				ref={filled}
				h={height}
			>
				<Box
					ref={group}
					h="100%"
				>
					<PanelGroup
						direction="horizontal"
						// Until it is measured, the panels would be drawn at the wrong width.
						style={{ opacity: narrowest === 0 ? 0 : 1 }}
					>
						{(listed || !table) && (
							<>
								<Panel
									id="tables"
									order={1}
									defaultSize={narrowest}
									minSize={narrowest}
									maxSize={LIST_SHARE}
								>
									<TablesPane
										icon={iconExplorer}
										tables={entries}
										pinned={kept?.pinnedTables ?? []}
										onTogglePin={(name) => toggleTablePin(connection, name)}
										activeTable={opened}
										emptyText={emptyText}
										onTableSelect={setOpened}
										onTableContextMenu={menu.reading}
										onTableActions={menu.changing}
										closeDisabled={!table}
										onClose={() =>
											updateConnection({
												id: connection,
												explorerTableList: false,
											})
										}
										newTable={{
											label: "Create a table",
											onClick: () => open("knowledge/models?tab=design"),
										}}
										extraSection={
											<Button
												variant="subtle"
												size="xs"
												leftSection={<Icon path={iconDownload} />}
												onClick={() => open("knowledge/models?tab=file")}
											>
												Save or restore the database
											</Button>
										}
									/>
								</Panel>
								<PanelDragger />
							</>
						)}
						<Panel
							id="explorer"
							order={2}
							minSize={narrowest}
						>
							{table ? (
								<ExplorerPane
									key={table.name}
									table={table}
									schema={schema.data}
									showList={listed}
									actions={actions}
								/>
							) : (
								<ExplorerIntroduction table={example?.name ?? "document"} />
							)}
						</Panel>
					</PanelGroup>
				</Box>
			</Box>
			<TableDefinition
				table={defined}
				schema={schema.data}
				onClose={() => setDefined(null)}
			/>
			{actions.modal}
			<DropTableModal
				client={client}
				table={dropping}
				onClose={() => setDropping(null)}
				onDropped={dropped}
			/>
		</>
	);
}
