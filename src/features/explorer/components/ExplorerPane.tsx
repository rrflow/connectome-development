import { Box, Button, Center, Divider, Group, Loader, Stack, Text, TextInput } from "@mantine/core";
import { useDebouncedValue, useInputState } from "@mantine/hooks";
import clsx from "clsx";
import { useContextMenu } from "mantine-contextmenu";
import { useLayoutEffect, useMemo, useState } from "react";
import { DataTable } from "~/components/DataTable";
import { tableColumns } from "~/components/DataTable/columns";
import { useInspector } from "~/providers/Inspector";
import {
	declaredProperties,
	type TableDeclaration,
	type WriteFamily,
	writeFamily,
} from "~/rrflow/client/mutations";
import { indexedColumns } from "~/rrflow/client/query-indexes";
import {
	isQueryableName,
	needsRegistration,
	orderFields,
	rowSource,
} from "~/rrflow/client/row-query";
import { describeRrdError } from "~/rrflow/runtime";
import { queryRefusal, type RrdSchemaView } from "~/rrflow/session";
import {
	iconChevronRight,
	iconFilter,
	iconPlus,
	iconRefresh,
	iconServer,
	iconTable,
} from "~/shared/assets/icons";
import { formatCount } from "~/shared/lib/format";
import { plural } from "~/shared/lib/text";
import type { ColumnSort } from "~/shared/types";
import { ActionButton } from "~/shared/ui/controls/ActionButton";
import { Pagination } from "~/shared/ui/controls/Pagination";
import { usePagination } from "~/shared/ui/controls/usePagination";
import { useEventSubscription } from "~/shared/ui/hooks/event-bus";
import { Icon } from "~/shared/ui/icon/Icon";
import { ContentPane } from "~/shared/ui/layout/ContentPane";
import { LoadingContainer } from "~/shared/ui/layout/LoadingContainer";
import { RecordsChangedEvent } from "~/shell/intents/events";
import { useConfigStore } from "~/shell/stores/config";
import { useExplorerWorkspace, useQueryIndexes } from "../hooks/useExplorerWorkspace";
import type { useRecordActions } from "../hooks/useRecordActions";
import { useTableRows } from "../hooks/useTableRows";
import { SelectionMenu } from "./SelectionMenu";
import classes from "./style.module.scss";
import { TableSummary } from "./TableSummary";
import { Unreadable } from "./Unreadable";

export interface ExplorerPaneProps {
	table: TableDeclaration & { mode: string };
	schema: RrdSchemaView | undefined;
	showList: boolean;
	actions: ReturnType<typeof useRecordActions>;
}

/**
 * One table's records as the engine holds them now: a grid of typed cells,
 * a WHERE filter, an order and pages the engine applies, how many rows the
 * filter admits as the engine counts them, selection on the page shown, and
 * the actions each row offers.
 */
export function ExplorerPane({ table, schema, showList, actions }: ExplorerPaneProps) {
	const { connection, open } = useExplorerWorkspace();
	const { showContextMenu } = useContextMenu();
	const pagination = usePagination();
	const [sort, setSort] = useState<ColumnSort | null>(null);
	const [selected, setSelected] = useState(new Set<string>());
	const [filtering, setFiltering] = useState(false);
	const [filter, setFilter] = useInputState("");
	const [applied] = useDebouncedValue(filtering ? filter : "", 500);

	const source = rowSource(table.model);
	const unregistered =
		table.mode !== "schemaless" &&
		source !== undefined &&
		needsRegistration(source) &&
		!table.properties[source];
	const readable = source !== undefined && isQueryableName(table.name) && !unregistered;
	const family = writeFamily(table.model);
	const declared = useMemo(
		() =>
			Object.fromEntries(
				Object.entries(declaredProperties(table, source as WriteFamily)).map(
					([name, rule]) => [name, rule.value_type as string],
				),
			),
		[table, source],
	);
	const sortable = (column: string) =>
		source !== undefined && orderFields(column, source, declared) !== null;
	const order = sort && source ? orderFields(sort[0], source, declared) : null;
	const offset = (pagination.currentPage - 1) * pagination.pageSize;
	const rows = useTableRows(readable ? source : undefined, table.name, applied, {
		order: order ? { fields: order, descending: sort?.[1] === "desc" } : null,
		limit: pagination.pageSize,
		offset,
	});
	const view = rows.data?.view;
	const count = rows.data?.total ?? 0;
	const page = view?.rows ?? [];
	const columns = useMemo(() => tableColumns(view?.columns ?? [], view?.rows ?? []), [view]);
	const chosen = page.filter((row) => selected.has(row.identity));
	const indexes = useQueryIndexes();
	const indexed = useMemo(
		() => (source ? indexedColumns(indexes.data ?? [], source, table.name) : undefined),
		[indexes.data, source, table.name],
	);
	const refusal = rows.isError
		? (queryRefusal(rows.error)?.reason ?? describeRrdError(rows.error))
		: null;

	useLayoutEffect(() => {
		pagination.setTotal(count);
	}, [pagination.setTotal, count]);

	// A shorter table moves a page past its end back to its last page.
	useLayoutEffect(() => {
		const last = Math.max(1, Math.ceil(count / pagination.pageSize));
		if (rows.data && pagination.currentPage > last) pagination.setCurrentPage(last);
	}, [rows.data, count, pagination.pageSize, pagination.currentPage, pagination.setCurrentPage]);

	// The selection is of rows shown; another page, order or filter shows others.
	// biome-ignore lint/correctness/useExhaustiveDependencies: each of these replaces the rows shown
	useLayoutEffect(() => {
		setSelected(new Set());
	}, [pagination.currentPage, pagination.pageSize, sort, applied]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: a new table starts on page one with nothing selected
	useLayoutEffect(() => {
		pagination.setCurrentPage(1);
		setSelected(new Set());
		setSort(null);
	}, [pagination.setCurrentPage, table.name]);

	useEventSubscription(RecordsChangedEvent, () => {
		rows.refetch();
	});

	const select = (identities: string[], on: boolean) =>
		setSelected((current) => {
			const next = new Set(current);
			for (const identity of identities) on ? next.add(identity) : next.delete(identity);
			return next;
		});
	const create = () => useInspector.getState().create(table.name);
	const revealList = () =>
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
						color="obsidian"
						variant="light"
						onClick={revealList}
					>
						<Icon path={iconChevronRight} />
					</ActionButton>
				)
			}
			rightSection={
				<Group align="center">
					{selected.size > 0 && (
						<>
							<SelectionMenu
								count={selected.size}
								canRetire={chosen.length > 0}
								onSelectAll={() =>
									setSelected(new Set(page.map((row) => row.identity)))
								}
								onInvert={() =>
									setSelected(
										new Set(
											page
												.map((row) => row.identity)
												.filter((identity) => !selected.has(identity)),
										),
									)
								}
								onClear={() => setSelected(new Set())}
								onCopyIds={() => actions.copyIds(chosen)}
								onCopyJson={() => actions.copyJson(chosen)}
								onRetire={() =>
									actions.retireRows(table, chosen, {
										title: "Retire records",
										description: `The ${chosen.length} selected records are retired from now. Their earlier versions stay in the engram's history.`,
										commitLabel: "Retire records",
									})
								}
							/>
							<Divider orientation="vertical" />
						</>
					)}
					{family && (
						<ActionButton
							onClick={create}
							label="Create record"
						>
							<Icon path={iconPlus} />
						</ActionButton>
					)}
					<ActionButton
						onClick={() => {
							rows.refetch();
						}}
						label="Refresh records"
					>
						<Icon path={iconRefresh} />
					</ActionButton>
					<ActionButton
						onClick={() => setFiltering(!filtering)}
						label={filtering ? "Hide filter" : "Filter records"}
					>
						<Icon path={iconFilter} />
					</ActionButton>
					<Divider orientation="vertical" />
					<Icon
						path={iconServer}
						mr={-6}
					/>
					<Text lineClamp={1}>
						{rows.isPending && readable
							? "loading..."
							: `${formatCount(count)} ${plural(count, "row")}`}
					</Text>
				</Group>
			}
		>
			<Stack
				pos="absolute"
				top={0}
				left={12}
				right={12}
				bottom={12}
				gap="xs"
			>
				{filtering && (
					<TextInput
						placeholder="Enter filter clause, such as title = &quot;Ada&quot; AND group = &quot;one&quot;"
						leftSection={<Icon path={iconFilter} />}
						value={filter}
						spellCheck={false}
						onChange={setFilter}
						autoFocus
						className={clsx(applied && refusal && classes.filterInvalid)}
						error={applied && refusal ? refusal : undefined}
					/>
				)}
				<TableSummary
					table={table}
					schema={schema}
					view={view}
					offset={offset}
				/>
				{!readable ? (
					<Unreadable
						model={table.model}
						source={source}
						unregistered={unregistered}
						onOpen={open}
					/>
				) : refusal && !view ? (
					<Center flex={1}>
						<Stack
							align="center"
							gap="xl"
						>
							<Box ta="center">
								<Text
									fz="lg"
									fw={600}
									c="bright"
								>
									Failed to display records
								</Text>
								<Text>The engine did not return this table's rows.</Text>
								<Text
									mt="md"
									c="red"
									ff="monospace"
									maw={500}
								>
									{refusal}
								</Text>
							</Box>
							<Button
								variant="gradient"
								leftSection={<Icon path={iconRefresh} />}
								onClick={() => rows.refetch()}
								loading={rows.isFetching}
							>
								Try again
							</Button>
						</Stack>
					</Center>
				) : rows.isPending ? (
					<Center flex={1}>
						<Loader />
					</Center>
				) : count > 0 ? (
					<Box
						flex={1}
						pos="relative"
					>
						<DataTable
							rows={page}
							columns={columns}
							sorting={sort}
							onSortingChange={setSort}
							indexed={indexed}
							canSort={sortable}
							selected={selected}
							onSelectionChange={(identity, on) => select([identity], on)}
							onSelectionChangeAll={select}
							onRowContextMenu={(event, row) =>
								showContextMenu(actions.rowMenu(table, row))(event)
							}
						/>
						<LoadingContainer visible={rows.isFetching} />
					</Box>
				) : (
					<Center flex={1}>
						<Stack
							align="center"
							gap="xl"
						>
							<Box ta="center">
								<Text
									fz="lg"
									fw={600}
									c="bright"
								>
									No records found
								</Text>
								<Text>
									{applied
										? "No record of this table matches the filter now"
										: "This table holds no records now"}
								</Text>
							</Box>
							{family && (
								<Button
									variant="gradient"
									leftSection={<Icon path={iconPlus} />}
									onClick={create}
								>
									Create record
								</Button>
							)}
						</Stack>
					</Center>
				)}
				{readable && (
					<Group
						gap="xs"
						justify="center"
					>
						<Pagination
							store={pagination}
							loading={rows.isLoading}
						/>
					</Group>
				)}
			</Stack>
		</ContentPane>
	);
}
