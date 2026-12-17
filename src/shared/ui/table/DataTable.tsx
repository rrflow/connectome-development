import { Checkbox, type CheckboxProps, ScrollArea, Table } from "@mantine/core";
import clsx from "clsx";
import type { MouseEvent } from "react";
import type { ColumnIndex } from "~/rrflow/client/query-indexes";
import { parseReference, type RecordReference } from "~/rrflow/client/references";
import type { RrdQueryRowView } from "~/rrflow/session";
import type { ColumnSort } from "~/shared/ui/table/columns";
import { useInspector } from "../inspector/store";
import { ColumnHeader } from "./ColumnHeader";
import { RowCell } from "./RowCell";
import classes from "./table.module.scss";

/** Widest cell before it is cut; the whole value shows on hover. */
const CELL_WIDTH = 320;

export interface RowSelection {
	/** The selected rows, by identity. */
	rows: ReadonlySet<string>;
	onChange: (identities: string[], selected: boolean) => void;
}

export interface DataTableProps {
	/** The rows to draw, already sorted and paged. */
	rows: RrdQueryRowView[];
	/** The columns to draw, in order; see `tableColumns`. */
	columns: string[];
	sorting?: ColumnSort | null;
	onSortingChange?: (sort: ColumnSort | null) => void;
	/** Whether a column can be sorted; every column when not given. */
	canSort?: (column: string) => boolean;
	/** Lets rows be selected, one by one or all that are shown. */
	selection?: RowSelection;
	onRowContextMenu?: (event: MouseEvent, row: RrdQueryRowView) => void;
	/** Opens a record a row or a cell names; the inspector when not given. */
	onOpen?: (reference: RecordReference) => void;
	/** The query indexes covering each column, marked on its header. */
	indexed?: Map<string, ColumnIndex[]>;
	className?: string;
}

const RowCheckbox = (props: CheckboxProps) => (
	<Checkbox
		size="xs"
		styles={{ input: { cursor: "pointer" }, root: { width: 16 } }}
		{...props}
	/>
);

/** Pressing a column's name orders by it, then the other way round, then not at all. */
const nextSort = (column: string, sorting: ColumnSort | null | undefined): ColumnSort | null => {
	if (sorting?.[0] !== column) return [column, "asc"];
	return sorting[1] === "asc" ? [column, "desc"] : null;
};

/**
 * Rows the engine returned, as a table: typed cells, `kind:id` links, headers
 * that order the rows, selection, a menu for each row, and a click that opens
 * the row in the inspector.
 */
export function DataTable(props: DataTableProps) {
	const { rows, columns, sorting, onSortingChange, canSort, selection, indexed } = props;
	const open = props.onOpen ?? useInspector.getState().inspect;
	const identities = rows.map((row) => row.identity);
	const chosen = identities.filter((identity) => selection?.rows.has(identity)).length;

	return (
		<ScrollArea
			className={clsx(classes.scroll, props.className)}
			styles={{ scrollbar: { zIndex: 4 } }}
			scrollbars="xy"
		>
			<Table className={classes.table}>
				<Table.Thead>
					<Table.Tr>
						{selection && (
							<Table.Th w={1}>
								<RowCheckbox
									aria-label="Select the rows on this page"
									checked={chosen > 0}
									indeterminate={chosen > 0 && chosen < rows.length}
									onChange={(event) =>
										selection.onChange(identities, event.currentTarget.checked)
									}
								/>
							</Table.Th>
						)}
						{columns.map((column) => (
							<ColumnHeader
								key={column}
								column={column}
								sorted={sorting?.[0] === column ? sorting[1] : undefined}
								indexes={indexed?.get(column)}
								onSort={
									onSortingChange && (canSort?.(column) ?? true)
										? () => onSortingChange(nextSort(column, sorting))
										: undefined
								}
							/>
						))}
					</Table.Tr>
				</Table.Thead>
				<Table.Tbody>
					{rows.map((row) => {
						const reference = parseReference(row.identity);
						return (
							<Table.Tr
								key={row.identity}
								className={reference ? classes.opens : undefined}
								onContextMenu={(event) => props.onRowContextMenu?.(event, row)}
								onClick={reference ? () => open(reference) : undefined}
							>
								{selection && (
									<Table.Td
										w={1}
										className={classes.cell}
										onClick={(event) => event.stopPropagation()}
									>
										<RowCheckbox
											aria-label={`Select ${row.identity}`}
											checked={selection.rows.has(row.identity)}
											onChange={(event) =>
												selection.onChange(
													[row.identity],
													event.currentTarget.checked,
												)
											}
										/>
									</Table.Td>
								)}
								{columns.map((column) => (
									<Table.Td
										key={column}
										maw={CELL_WIDTH}
										className={classes.cell}
									>
										<RowCell
											row={row}
											column={column}
											onOpen={open}
										/>
									</Table.Td>
								))}
							</Table.Tr>
						);
					})}
				</Table.Tbody>
			</Table>
		</ScrollArea>
	);
}
