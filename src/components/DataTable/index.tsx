import {
	Box,
	type BoxProps,
	Checkbox,
	Group,
	ScrollArea,
	Table,
	Text,
	Tooltip,
} from "@mantine/core";
import clsx from "clsx";
import type { MouseEvent } from "react";
import { useInspector } from "~/providers/Inspector/store";
import { type ColumnIndex, indexHint } from "~/rrflow/client/query-indexes";
import { parseReference, type RecordReference } from "~/rrflow/client/references";
import type { RrdQueryRowView } from "~/rrflow/session";
import { iconChevronDown, iconChevronUp, iconIndex } from "~/shared/assets/icons";
import type { ColumnSort } from "~/shared/types";
import { Icon } from "~/shared/ui/icon/Icon";
import { RowCell } from "./RowCell";
import classes from "./style.module.scss";

/** Widest cell before it is cut; the whole value shows on hover. */
const CELL_WIDTH = 320;

export interface DataTableProps extends BoxProps {
	/** The rows to draw, already sorted and paged. */
	rows: RrdQueryRowView[];
	/** The columns to draw, in order; see `tableColumns`. */
	columns: string[];
	sorting?: ColumnSort | null;
	onSortingChange?: (sort: ColumnSort | null) => void;
	/** Whether a column can be sorted; every column when not given. */
	canSort?: (column: string) => boolean;
	/** Selected rows by identity. */
	selected?: Set<string>;
	onSelectionChange?: (identity: string, isSelected: boolean) => void;
	onSelectionChangeAll?: (identities: string[], isSelected: boolean) => void;
	onRowContextMenu?: (event: MouseEvent, row: RrdQueryRowView) => void;
	/** Opens a record a row or a cell names; the inspector when not given. */
	onOpen?: (reference: RecordReference) => void;
	/** The query indexes covering each column, marked on its header. */
	indexed?: Map<string, ColumnIndex[]>;
}

/**
 * Rows the engine returned, as a table: typed cells, `kind:id` links, sortable
 * headers, selection, a context menu per row, and a click that opens the row
 * in the inspector.
 */
export function DataTable({
	rows,
	columns,
	sorting,
	onSortingChange,
	canSort = () => true,
	selected,
	onSelectionChange,
	onSelectionChangeAll,
	onRowContextMenu,
	onOpen,
	indexed,
	className,
	...rest
}: DataTableProps) {
	const open = onOpen ?? useInspector.getState().inspect;
	const identities = rows.map((row) => row.identity);
	const some = identities.some((identity) => selected?.has(identity));
	const every = identities.length > 0 && identities.every((identity) => selected?.has(identity));

	const sorts = (column: string) => onSortingChange !== undefined && canSort(column);
	const toggleSort = (column: string) => {
		if (!onSortingChange || !canSort(column)) return;
		const [current, direction] = sorting ?? [];
		if (current !== column) onSortingChange([column, "asc"]);
		else if (direction === "asc") onSortingChange([column, "desc"]);
		else onSortingChange(null);
	};

	return (
		<ScrollArea
			className={clsx(classes.root, className)}
			styles={{ scrollbar: { zIndex: 4 } }}
			scrollbars="xy"
			{...rest}
		>
			<Table className={classes.table}>
				<Table.Thead>
					<Table.Tr>
						{onSelectionChangeAll && (
							<Table.Th
								w={1}
								style={{ whiteSpace: "nowrap" }}
							>
								<Checkbox
									size="xs"
									aria-label="Select the rows on this page"
									styles={{ input: { cursor: "pointer" }, root: { width: 16 } }}
									indeterminate={some && !every}
									checked={some}
									onChange={(event) =>
										onSelectionChangeAll(
											identities,
											event.currentTarget.checked,
										)
									}
								/>
							</Table.Th>
						)}
						{columns.map((column) => (
							<Table.Th key={column}>
								<Group
									wrap="nowrap"
									gap="xs"
									title={sorts(column) ? "Sort by this column" : undefined}
									style={{
										cursor: sorts(column) ? "pointer" : undefined,
										userSelect: "none",
										WebkitUserSelect: "none",
									}}
									onClick={() => toggleSort(column)}
								>
									<Text
										span
										fw={700}
									>
										{column}
									</Text>
									{indexed?.has(column) && (
										<Tooltip
											label={`Indexed: ${indexHint(indexed.get(column) ?? [])}`}
											multiline
											maw={360}
										>
											<Icon
												path={iconIndex}
												size="sm"
												c="violet"
												aria-label={`${column} is indexed`}
											/>
										</Tooltip>
									)}
									{sorting?.[0] === column && (
										<Icon
											path={
												sorting[1] === "asc"
													? iconChevronDown
													: iconChevronUp
											}
											c="obsidian.3"
										/>
									)}
								</Group>
							</Table.Th>
						))}
					</Table.Tr>
				</Table.Thead>
				<Table.Tbody>
					{rows.map((row) => {
						const reference = parseReference(row.identity);
						return (
							<Box
								key={row.identity}
								component="tr"
								onContextMenu={(event: MouseEvent) =>
									onRowContextMenu?.(event, row)
								}
								onClick={reference ? () => open(reference) : undefined}
								style={{ cursor: reference ? "pointer" : undefined }}
							>
								{onSelectionChange && (
									<Table.Td
										h={37}
										w={1}
										style={{ whiteSpace: "nowrap" }}
										className={classes.tableValue}
										onClick={(event) => event.stopPropagation()}
									>
										<Checkbox
											size="xs"
											aria-label={`Select ${row.identity}`}
											checked={selected?.has(row.identity) ?? false}
											styles={{
												input: { cursor: "pointer" },
												root: { width: 16 },
											}}
											onChange={(event) =>
												onSelectionChange(
													row.identity,
													event.currentTarget.checked,
												)
											}
										/>
									</Table.Td>
								)}
								{columns.map((column) => (
									<Table.Td
										key={column}
										h={37}
										maw={CELL_WIDTH}
										className={classes.tableValue}
									>
										<RowCell
											row={row}
											column={column}
											onOpen={open}
										/>
									</Table.Td>
								))}
							</Box>
						);
					})}
				</Table.Tbody>
			</Table>
		</ScrollArea>
	);
}
