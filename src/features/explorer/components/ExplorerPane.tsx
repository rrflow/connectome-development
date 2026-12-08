import { Box, Button, Center, Divider, Group, Loader, Stack, Text, TextInput } from "@mantine/core";
import { useDebouncedValue, useInputState } from "@mantine/hooks";
import clsx from "clsx";
import { useContextMenu } from "mantine-contextmenu";
import { useLayoutEffect, useMemo, useState } from "react";
import { ActionButton } from "~/components/ActionButton";
import { DataTable } from "~/components/DataTable";
import { sortRows, tableColumns } from "~/components/DataTable/columns";
import { Icon } from "~/components/Icon";
import { LoadingContainer } from "~/components/LoadingContainer";
import { Pagination } from "~/components/Pagination";
import { usePagination } from "~/components/Pagination/hook";
import { ContentPane } from "~/components/Pane";
import { useEventSubscription } from "~/hooks/state/event";
import { useInspector } from "~/providers/Inspector";
import {
	BUILT_IN_FIELDS,
	declaredProperties,
	type TableDeclaration,
	writeFamily,
} from "~/rrflow/client/mutations";
import { indexedColumns } from "~/rrflow/client/query-indexes";
import {
	engineOrders,
	isQueryableName,
	needsRegistration,
	rowSource,
	windowStart,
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
import type { ColumnSort } from "~/shared/types";
import { RecordsChangedEvent } from "~/shared/util/platform/global-events";
import { plural } from "~/shared/util/text/helpers";
import { useConfigStore } from "~/shell/stores/config";
import { useExplorerWorkspace, useQueryIndexes } from "../hooks/useExplorerWorkspace";
import type { useRecordActions } from "../hooks/useRecordActions";
import { useTableCount, useTableRows } from "../hooks/useTableRows";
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
 * a WHERE filter the engine checks, a sort the engine applies where it can,
 * an exact row count from the engine, pages over every row (read in windows
 * with OFFSET),
 * selection, and the actions each row offers.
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
	// The engine orders the read by built-in fields and declared properties.
	const order =
		sort &&
		family &&
		engineOrders(sort[0], BUILT_IN_FIELDS[family], declaredProperties(table, family))
			? { field: sort[0], descending: sort[1] === "desc" }
			: undefined;
	const start = (pagination.currentPage - 1) * pagination.pageSize;
	const offset = windowStart(start);
	const rows = useTableRows(readable ? source : undefined, table.name, applied, order, offset);
	const counted = useTableCount(readable ? source : undefined, table.name, applied);
	const view = rows.data;
	const read = view?.rows ?? [];
	const returned = view?.returned_rows ?? 0;
	// Without the engine's count, page over what the window holds and say so.
	const count = counted.data ?? offset + returned;
	const more =
		counted.data === undefined && view !== undefined && (view.truncated || returned > 0);
	const columns = useMemo(() => tableColumns(view?.columns ?? [], view?.rows ?? []), [view]);
	const indexes = useQueryIndexes();
	const indexed = useMemo(
		() => (source ? indexedColumns(indexes.data ?? [], source, table.name) : undefined),
		[indexes.data, source, table.name],
	);
	const ordered = useMemo(
		() => (sort && !order ? sortRows(read, sort[0], sort[1] === "desc") : read),
		[read, sort, order],
	);
	const page = ordered.slice(start - offset, start - offset + pagination.pageSize);
	const chosen = read.filter((row) => selected.has(row.identity));
	const refusal = rows.isError
		? (queryRefusal(rows.error)?.reason ?? describeRrdError(rows.error))
		: null;

	useLayoutEffect(() => {
		pagination.setTotal(count);
	}, [pagination.setTotal, count]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: a new table starts on page one with nothing selected
	useLayoutEffect(() => {
		pagination.setCurrentPage(1);
		setSelected(new Set());
		setSort(null);
	}, [pagination.setCurrentPage, table.name]);

	useEventSubscription(RecordsChangedEvent, () => {
		rows.refetch();
		counted.refetch();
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
									setSelected(new Set(read.map((row) => row.identity)))
								}
								onInvert={() =>
									setSelected(
										new Set(
											read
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
							counted.refetch();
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
					<Text
						lineClamp={1}
						title={
							more
								? `The engine did not count this table${counted.error ? `: ${describeRrdError(counted.error)}` : ""}. Pages cover the rows read so far.`
								: sort && !order && count > read.length
									? `${sort[0]} is not a column the engine orders by, so the sort orders rows ${formatCount(offset + 1)} to ${formatCount(offset + read.length)} only.`
									: undefined
						}
					>
						{rows.isPending && readable
							? "loading..."
							: `${formatCount(count)}${more ? "+" : ""} ${plural(count, "row")}`}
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
