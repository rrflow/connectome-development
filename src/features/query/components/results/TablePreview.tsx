import { Box, Center, Divider, Group, ScrollArea, Stack, Table, Text } from "@mantine/core";
import { useLayoutEffect, useMemo, useState } from "react";
import { ValueCell } from "~/components/DataTable/ValueCell";
import { Icon } from "~/components/Icon";
import { Pagination } from "~/components/Pagination";
import { usePagination } from "~/components/Pagination/hook";
import { type PlainValue, plainValue } from "~/rrflow/client/query-values";
import { parseReference } from "~/rrflow/client/references";
import type { RrdQueryRowView } from "~/rrflow/session";
import { iconChevronDown, iconChevronUp, iconTable } from "~/shared/assets/icons";
import { useInspection } from "../../state/inspection";
import type { PreviewProps } from "./preview";
import { RunSummary } from "./RunSummary";

/** Columns that say what a row is and what it links, shown first in this order. */
const LEADING = [
	"id",
	"kind",
	"from_kind",
	"from_id",
	"to_kind",
	"to_id",
	"relation_kind",
	"relation_id",
	"node_kind",
	"node_id",
	"depth",
];
/** Widest cell before it is cut; the whole value shows on hover. */
const CELL_WIDTH = 320;

interface Sort {
	column: string;
	descending: boolean;
}

function compare(a: PlainValue | undefined, b: PlainValue | undefined): number {
	if (a === b) return 0;
	if (a === undefined || a === null) return 1;
	if (b === undefined || b === null) return -1;
	if (typeof a === "number" && typeof b === "number") return a - b;
	return String(typeof a === "object" ? JSON.stringify(a) : a).localeCompare(
		String(typeof b === "object" ? JSON.stringify(b) : b),
		undefined,
		{ numeric: true },
	);
}

function sortValue(row: RrdQueryRowView, column: string): PlainValue | undefined {
	if (column === "identity") return row.identity;
	const value = row.typed[column];
	return value === undefined ? undefined : plainValue(value);
}

/** One query's rows as a table: typed cells, sortable columns, pages, rows that open in the inspector. */
export function TablePreview({ runs, selected }: PreviewProps) {
	const run = runs[selected];
	const rows = run?.result?.rows ?? [];
	const pagination = usePagination();
	const [sort, setSort] = useState<Sort | null>(null);
	const open = useInspection((state) => state.open);

	const columns = useMemo(() => {
		const all = run?.result?.columns ?? [];
		return [
			"identity",
			...LEADING.filter((column) => all.includes(column)),
			...all.filter((column) => !LEADING.includes(column)),
		];
	}, [run]);

	const ordered = useMemo(() => {
		if (!sort) return rows;
		const sorted = [...rows].sort((a, b) =>
			compare(sortValue(a, sort.column), sortValue(b, sort.column)),
		);
		return sort.descending ? sorted.reverse() : sorted;
	}, [rows, sort]);

	useLayoutEffect(() => {
		pagination.setTotal(rows.length);
	}, [pagination.setTotal, rows.length]);

	if (!run) return null;

	const start = (pagination.currentPage - 1) * pagination.pageSize;
	const page = ordered.slice(start, start + pagination.pageSize);
	const toggle = (column: string) =>
		setSort((current) =>
			current?.column === column
				? current.descending
					? null
					: { column, descending: true }
				: { column, descending: false },
		);

	return (
		<Stack
			flex={1}
			gap="xs"
			mih={0}
		>
			<RunSummary run={run} />
			{!run.result ? (
				<Text
					pl="md"
					c="red"
					ff="mono"
					style={{ whiteSpace: "pre-wrap" }}
				>
					{run.refusal?.reason}
				</Text>
			) : rows.length === 0 ? (
				<Center
					h="100%"
					mih={80}
					c="obsidian"
				>
					<Stack>
						<Icon
							path={iconTable}
							mx="auto"
							size="lg"
						/>
						The engine returned zero rows for this query
					</Stack>
				</Center>
			) : (
				<>
					<ScrollArea
						flex={1}
						type="auto"
					>
						<Table
							fz="sm"
							striped
							highlightOnHover
							stickyHeader
							style={{ whiteSpace: "nowrap" }}
						>
							<Table.Thead>
								<Table.Tr>
									{columns.map((column) => (
										<Table.Th
											key={column}
											onClick={() => toggle(column)}
											style={{ cursor: "pointer", userSelect: "none" }}
											title="Sort by this column"
										>
											<Group
												gap={4}
												wrap="nowrap"
											>
												{column}
												{sort?.column === column && (
													<Icon
														path={
															sort.descending
																? iconChevronDown
																: iconChevronUp
														}
														size="sm"
													/>
												)}
											</Group>
										</Table.Th>
									))}
								</Table.Tr>
							</Table.Thead>
							<Table.Tbody>
								{page.map((row) => {
									const reference = parseReference(row.identity);
									return (
										<Table.Tr
											key={row.identity}
											onClick={reference ? () => open(reference) : undefined}
											style={{ cursor: reference ? "pointer" : undefined }}
										>
											{columns.map((column) => (
												<Table.Td
													key={column}
													maw={CELL_WIDTH}
													style={{
														overflow: "hidden",
														textOverflow: "ellipsis",
													}}
												>
													{column === "identity" ? (
														<Text
															span
															fz="sm"
															ff="monospace"
															title={row.identity}
														>
															{row.identity}
														</Text>
													) : (
														<ValueCell
															value={row.typed[column]}
															onOpen={open}
														/>
													)}
												</Table.Td>
											))}
										</Table.Tr>
									);
								})}
							</Table.Tbody>
						</Table>
					</ScrollArea>
					<Divider />
					<Box
						px="sm"
						pb="xs"
					>
						<Pagination store={pagination} />
					</Box>
				</>
			)}
		</Stack>
	);
}
