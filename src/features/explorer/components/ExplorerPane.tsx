import { Box, Button, Center, Group, Loader, Stack, Text, TextInput } from "@mantine/core";
import { useContextMenu } from "mantine-contextmenu";
import { useMemo } from "react";
import { writeFamily } from "~/rrflow/client/mutations";
import { indexedColumns } from "~/rrflow/client/query-indexes";
import type { RrdSchemaView } from "~/rrflow/session";
import {
	iconChevronRight,
	iconFilter,
	iconPlus,
	iconRefresh,
	iconTable,
} from "~/shared/assets/icons";
import { ActionButton } from "~/shared/ui/controls/ActionButton";
import { Pagination } from "~/shared/ui/controls/Pagination";
import { Icon } from "~/shared/ui/icon/Icon";
import { useInspector } from "~/shared/ui/inspector/store";
import { ContentPane } from "~/shared/ui/layout/ContentPane";
import { LoadingContainer } from "~/shared/ui/layout/LoadingContainer";
import { DataTable } from "~/shared/ui/table/DataTable";
import { useConfigStore } from "~/shell/stores/config";
import { useExplorerWorkspace, useQueryIndexes } from "../hooks/useExplorerWorkspace";
import type { useRecordActions } from "../hooks/useRecordActions";
import { type ExplorerTable, type RowPage, useRowPage } from "../hooks/useRowPage";
import { PaneMessage } from "./PaneMessage";
import { PaneTools } from "./PaneTools";
import { TableSummary } from "./TableSummary";
import { Unreadable } from "./Unreadable";

type Actions = ReturnType<typeof useRecordActions>;

export interface ExplorerPaneProps {
	table: ExplorerTable;
	schema: RrdSchemaView | undefined;
	showList: boolean;
	actions: Actions;
}

const FILTER_EXAMPLE = 'Enter filter clause, such as title = "Ada" AND group = "one"';

/** The rows of the page, or why there are none. */
function Rows(props: {
	table: ExplorerTable;
	page: RowPage;
	actions: Actions;
	onCreate?: () => void;
}) {
	const { table, page, actions, onCreate } = props;
	const { open } = useExplorerWorkspace();
	const { showContextMenu } = useContextMenu();
	const indexes = useQueryIndexes();
	const { source } = page;
	const indexed = useMemo(
		() => (source ? indexedColumns(indexes.data ?? [], source, table.name) : undefined),
		[indexes.data, source, table.name],
	);

	if (!page.readable) {
		return (
			<Unreadable
				model={table.model}
				source={page.source}
				unregistered={page.unregistered}
				onOpen={open}
			/>
		);
	}
	if (page.refusal && !page.view) {
		return (
			<PaneMessage
				title="Failed to display records"
				action={
					<Button
						variant="gradient"
						leftSection={<Icon path={iconRefresh} />}
						loading={page.isFetching}
						onClick={page.refresh}
					>
						Try again
					</Button>
				}
			>
				<Text>The engine did not return this table's rows.</Text>
				<Text
					mt="md"
					c="red"
					ff="monospace"
					maw={500}
				>
					{page.refusal}
				</Text>
			</PaneMessage>
		);
	}
	if (page.isPending) {
		return (
			<Center flex={1}>
				<Loader />
			</Center>
		);
	}
	if (page.count === 0) {
		return (
			<PaneMessage
				title="No records found"
				action={
					onCreate && (
						<Button
							variant="gradient"
							leftSection={<Icon path={iconPlus} />}
							onClick={onCreate}
						>
							Create record
						</Button>
					)
				}
			>
				<Text>
					{page.filtered
						? "No record of this table matches the filter now"
						: "This table holds no records now"}
				</Text>
			</PaneMessage>
		);
	}
	return (
		<Box
			flex={1}
			pos="relative"
		>
			<DataTable
				rows={page.rows}
				columns={page.columns}
				sorting={page.sort}
				onSortingChange={page.setSort}
				canSort={page.canSort}
				indexed={indexed}
				selection={page.selection}
				onRowContextMenu={(event, row) =>
					showContextMenu(actions.rowMenu(table, row))(event)
				}
			/>
			<LoadingContainer visible={page.isFetching} />
		</Box>
	);
}

/**
 * One table's records as the engine holds them now: typed cells, a WHERE
 * filter, an order and pages the engine applies, how many rows the filter
 * admits as the engine counts them, and what can be done with each row. Give
 * it the table's name as its key.
 */
export function ExplorerPane({ table, schema, showList, actions }: ExplorerPaneProps) {
	const { connection } = useExplorerWorkspace();
	const page = useRowPage(table);
	const onCreate = writeFamily(table.model)
		? () => useInspector.getState().create(table.name)
		: undefined;
	const showTables = () =>
		useConfigStore.getState().updateConnection({ id: connection, explorerTableList: true });

	return (
		<ContentPane
			title="Record Explorer"
			icon={iconTable}
			leftSection={
				!showList && (
					<ActionButton
						label="Reveal tables"
						mr="sm"
						variant="light"
						onClick={showTables}
					>
						<Icon path={iconChevronRight} />
					</ActionButton>
				)
			}
			rightSection={
				<PaneTools
					table={table}
					page={page}
					actions={actions}
					onCreate={onCreate}
				/>
			}
		>
			<Stack
				flex={1}
				mih={0}
				gap="xs"
			>
				{page.filter !== null && (
					<TextInput
						autoFocus
						aria-label="Filter"
						placeholder={FILTER_EXAMPLE}
						leftSection={<Icon path={iconFilter} />}
						spellCheck={false}
						value={page.filter}
						onChange={(event) => page.setFilter(event.currentTarget.value)}
						error={page.filtered && page.refusal}
					/>
				)}
				<TableSummary
					table={table}
					schema={schema}
					view={page.view}
					offset={page.offset}
				/>
				<Rows
					table={table}
					page={page}
					actions={actions}
					onCreate={onCreate}
				/>
				{page.readable && (
					<Group
						gap="xs"
						justify="center"
					>
						<Pagination
							store={page.pagination}
							loading={page.isPending}
						/>
					</Group>
				)}
			</Stack>
		</ContentPane>
	);
}
