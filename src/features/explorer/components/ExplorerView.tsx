import { Box, Button, Group, Text } from "@mantine/core";
import { useQueryClient } from "@tanstack/react-query";
import { memo, useState } from "react";
import { Panel, PanelGroup } from "react-resizable-panels";
import { adapter } from "~/adapter";
import { Icon } from "~/components/Icon";
import { Introduction } from "~/components/Introduction";
import { PanelDragger } from "~/components/Pane/dragger";
import { TablesPane } from "~/components/TablesPane";
import { tableEntry } from "~/components/TablesPane/entries";
import { useIntent } from "~/hooks/app/routing";
import { useFillHeight } from "~/hooks/ui/fill-height";
import { usePanelMinSize } from "~/hooks/ui/panels";
import { useInspector } from "~/providers/Inspector";
import { writeFamily } from "~/rrflow/client/mutations";
import { rowSource, tableRowsQuery } from "~/rrflow/client/row-query";
import { schemaQueryKey } from "~/rrflow/client/schema-views";
import {
	iconAPI,
	iconDelete,
	iconDownload,
	iconExplorer,
	iconModel,
	iconOpen,
	iconPlus,
	iconQuery,
	iconTable,
	iconUpload,
} from "~/shared/assets/icons";
import { DropTableModal } from "~/shared/ui/change/DropTableModal";
import { RecordsChangedEvent } from "~/shared/util/platform/global-events";
import { useConfigStore } from "~/shell/stores/config";
import {
	ExplorerContext,
	type ExplorerWorkspace,
	useExplorerWorkspace,
	useSchema,
} from "../hooks/useExplorerWorkspace";
import { useRecordActions } from "../hooks/useRecordActions";
import { useTableExport } from "../hooks/useTableExport";
import { EXPORT_FORMATS } from "../services/table-export";
import { ExplorerPane } from "./ExplorerPane";
import { TableDefinition } from "./TableDefinition";

const TablesPaneLazy = memo(TablesPane);

/** The Explorer over one project's engine session: its tables, and the records of the one chosen. */
export function ExplorerView({ workspace }: { workspace: ExplorerWorkspace }) {
	return (
		<ExplorerContext.Provider value={workspace}>
			<Explorer />
		</ExplorerContext.Provider>
	);
}

function Explorer() {
	const { connection, open, client, sessionKey } = useExplorerWorkspace();
	const queries = useQueryClient();
	const [dropping, setDropping] = useState<string | null>(null);
	const schema = useSchema();
	const actions = useRecordActions();
	const exportTable = useTableExport();
	const project = useConfigStore((state) =>
		state.connections.find((entry) => entry.id === connection),
	);
	const showList = project?.explorerTableList !== false;
	const pinned = project?.pinnedTables ?? [];
	const [activeTable, setActiveTable] = useState<string>();
	const [definition, setDefinition] = useState<string | null>(null);
	const [fillRef, fillHeight] = useFillHeight<HTMLDivElement>();
	const [minSize, ref] = usePanelMinSize(275);

	const tables = schema.data?.tables ?? [];
	const active = tables.find((table) => table.name === activeTable);
	const firstRecords =
		tables.find((table) => writeFamily(table.model) === "record")?.name ?? "document";

	useIntent("explore-table", ({ table }) => setActiveTable(table));

	const setList = (shown: boolean) =>
		useConfigStore.getState().updateConnection({ id: connection, explorerTableList: shown });

	const tableMenu = (name: string) => {
		const table = tables.find((entry) => entry.name === name);
		const family = table ? writeFamily(table.model) : null;
		const source = table ? rowSource(table.model) : undefined;
		return [
			{
				key: "open",
				title: "View records",
				icon: <Icon path={iconTable} />,
				onClick: () => setActiveTable(name),
			},
			{
				key: "new",
				title: "Create new record",
				icon: <Icon path={iconPlus} />,
				disabled: !family,
				onClick: () => useInspector.getState().create(name),
			},
			{
				key: "query",
				title: "Query this table",
				icon: <Icon path={iconQuery} />,
				disabled: !source,
				onClick: () =>
					source && actions.queryInTab(name, tableRowsQuery(source, name, "", 50)),
			},
		];
	};

	const tableActions = (name: string) => {
		const table = tables.find((entry) => entry.name === name);
		return [
			{
				key: "definition",
				title: "Show definition",
				icon: <Icon path={iconAPI} />,
				onClick: () => setDefinition(name),
			},
			{
				key: "design",
				title: "Design table",
				icon: <Icon path={iconModel} />,
				onClick: () =>
					open(`knowledge/models?tab=design&table=${encodeURIComponent(name)}`),
			},
			{
				key: "export",
				title: "Export table",
				icon: <Icon path={iconDownload} />,
				disabled: !table || !writeFamily(table.model),
				items: EXPORT_FORMATS.map(({ format, label }) => ({
					key: `export-${format}`,
					title: `As ${label}`,
					onClick: () => table && exportTable(table, format),
				})),
			},
			{
				key: "import",
				title: "Import rows",
				icon: <Icon path={iconUpload} />,
				disabled: !table || !writeFamily(table.model),
				onClick: () =>
					open(`knowledge/models?tab=import&table=${encodeURIComponent(name)}`),
			},
			{ key: "divider-2" },
			{
				key: "clear",
				title: "Clear table",
				color: "pink.7",
				icon: <Icon path={iconDelete} />,
				disabled: !table || !writeFamily(table.model),
				onClick: () => table && actions.clearTable(table),
			},
			{
				key: "drop",
				title: "Remove table",
				color: "pink.7",
				icon: <Icon path={iconDelete} />,
				onClick: () => setDropping(name),
			},
		];
	};

	return (
		<>
			<Box
				ref={fillRef}
				h={fillHeight}
			>
				<Box
					h="100%"
					ref={ref}
				>
					<PanelGroup
						direction="horizontal"
						style={{ opacity: minSize === 0 ? 0 : 1 }}
					>
						{(showList || !active) && (
							<>
								<Panel
									defaultSize={minSize}
									minSize={minSize}
									maxSize={35}
									id="tables"
									order={1}
								>
									<TablesPaneLazy
										icon={iconExplorer}
										tables={tables.map(tableEntry)}
										pinned={pinned}
										onTogglePin={(table) =>
											useConfigStore
												.getState()
												.toggleTablePin(connection, table)
										}
										activeTable={activeTable}
										emptyText={
											schema.isPending
												? "Reading the schema…"
												: schema.isError
													? "The schema could not be read"
													: "No tables found"
										}
										closeDisabled={!active}
										onTableSelect={setActiveTable}
										onTableContextMenu={tableMenu}
										onTableActions={tableActions}
										onClose={() => setList(false)}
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
							minSize={minSize}
						>
							{active ? (
								<ExplorerPane
									table={active}
									schema={schema.data}
									showList={showList}
									actions={actions}
								/>
							) : (
								<Introduction
									title="Explorer"
									icon={iconExplorer}
									snippet={{
										language: "rrflowql",
										title: "RRFlowQL",
										code: `
										-- Read a table's records as they are now
										FROM record:${firstRecords} AT VALID ${Date.now()} KNOWN HEAD PROJECT * LIMIT 10
									`,
									}}
								>
									<Text>
										The explorer view provides an easy way to browse your tables
										and records without writing any queries. Choose a table on
										the left.
									</Text>
									<Group>
										<Button
											flex={1}
											variant="gradient"
											leftSection={<Icon path={iconPlus} />}
											onClick={() => open("knowledge/models?tab=design")}
										>
											Create a table
										</Button>
										<Button
											flex={1}
											variant="light"
											leftSection={<Icon path={iconTable} />}
											onClick={() => open("knowledge/models")}
										>
											Open the schema
										</Button>
										<Button
											flex={1}
											color="obsidian"
											variant="light"
											rightSection={<Icon path={iconOpen} />}
											onClick={() =>
												adapter.openUrl(
													"https://github.com/rrflow/connectome-development",
												)
											}
										>
											Learn more
										</Button>
									</Group>
								</Introduction>
							)}
						</Panel>
					</PanelGroup>
				</Box>
			</Box>
			<TableDefinition
				table={definition}
				schema={schema.data}
				onClose={() => setDefinition(null)}
			/>
			{actions.modal}
			<DropTableModal
				client={client}
				table={dropping}
				onClose={() => setDropping(null)}
				onDropped={() => {
					if (dropping === activeTable) setActiveTable(undefined);
					setDropping(null);
					void queries.invalidateQueries({ queryKey: schemaQueryKey(sessionKey) });
					RecordsChangedEvent.dispatch(null);
				}}
			/>
		</>
	);
}
