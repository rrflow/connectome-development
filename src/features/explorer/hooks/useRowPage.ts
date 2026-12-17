import { useDebouncedValue } from "@mantine/hooks";
import { useEffect, useMemo, useState } from "react";
import {
	declaredProperties,
	type TableDeclaration,
	type WriteFamily,
} from "~/rrflow/client/mutations";
import {
	isQueryableName,
	needsRegistration,
	orderFields,
	rowSource,
} from "~/rrflow/client/row-query";
import { describeRrdError } from "~/rrflow/runtime";
import { queryRefusal, type RrdQueryRowView } from "~/rrflow/session";
import { usePagination } from "~/shared/ui/controls/usePagination";
import { useEventSubscription } from "~/shared/ui/hooks/event-bus";
import type { ColumnSort } from "~/shared/ui/table/columns";
import { tableColumns } from "~/shared/ui/table/columns";
import { RecordsChangedEvent } from "~/shell/intents/events";
import { useTableRows } from "./useTableRows";

/** How long typing a filter has to pause before the engine is asked, in milliseconds. */
const FILTER_AFTER = 500;

export type ExplorerTable = TableDeclaration & { mode: string };

/** How the engine reads a table's rows, and what stands in the way when it cannot. */
function readingOf(table: ExplorerTable) {
	const source = rowSource(table.model);
	const unregistered =
		table.mode !== "schemaless" &&
		source !== undefined &&
		needsRegistration(source) &&
		!table.properties[source];
	const readable = source !== undefined && isQueryableName(table.name) && !unregistered;
	return { source, unregistered, readable };
}

/**
 * One page of a table's rows: the filter, the order and the page a person
 * chose, all applied by the engine, what it answered, and the rows selected on
 * the page. Make it anew for each table, so nothing of one carries to another.
 */
export function useRowPage(table: ExplorerTable) {
	const { source, unregistered, readable } = readingOf(table);
	const pagination = usePagination();
	const { currentPage, pageSize, setTotal } = pagination;
	const [sort, setSort] = useState<ColumnSort | null>(null);
	/** The filter typed, or null while there is no field for one. */
	const [filter, setFilter] = useState<string | null>(null);
	const [applied] = useDebouncedValue(filter ?? "", FILTER_AFTER);
	const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());

	const declared = useMemo(() => {
		const rules = Object.entries(declaredProperties(table, source as WriteFamily));
		return Object.fromEntries(rules.map(([name, rule]) => [name, String(rule.value_type)]));
	}, [table, source]);
	const fieldsOf = (column: string) => (source ? orderFields(column, source, declared) : null);
	const fields = sort && fieldsOf(sort[0]);

	const offset = (currentPage - 1) * pageSize;
	const read = useTableRows(readable ? source : undefined, table.name, applied, {
		order: fields ? { fields, descending: sort?.[1] === "desc" } : null,
		limit: pageSize,
		offset,
	});
	const view = read.data?.view;
	const count = read.data?.total ?? 0;
	const rows = view?.rows ?? [];
	const columns = useMemo(() => tableColumns(view?.columns ?? [], view?.rows ?? []), [view]);

	useEffect(() => {
		if (read.data) setTotal(read.data.total);
	}, [read.data, setTotal]);

	// What is selected is on screen; other rows have taken its place.
	// biome-ignore lint/correctness/useExhaustiveDependencies: each of these replaces the rows shown
	useEffect(() => {
		setSelected(new Set());
	}, [currentPage, pageSize, sort, applied]);

	useEventSubscription(RecordsChangedEvent, () => void read.refetch());

	const identities = rows.map((row) => row.identity);
	const selection = {
		rows: selected,
		/** The selected rows themselves. */
		chosen: rows.filter((row: RrdQueryRowView) => selected.has(row.identity)),
		onChange: (changed: string[], on: boolean) =>
			setSelected((current) => {
				const next = new Set(current);
				for (const identity of changed) {
					if (on) next.add(identity);
					else next.delete(identity);
				}
				return next;
			}),
		all: () => setSelected(new Set(identities)),
		invert: () =>
			setSelected(new Set(identities.filter((identity) => !selected.has(identity)))),
		clear: () => setSelected(new Set()),
	};

	return {
		source,
		unregistered,
		readable,
		pagination,
		sort,
		setSort,
		canSort: (column: string) => fieldsOf(column) !== null,
		filter,
		setFilter,
		/** Whether the rows shown went through the filter. */
		filtered: applied !== "",
		view,
		rows,
		columns,
		count,
		offset,
		selection,
		isPending: read.isPending,
		isFetching: read.isFetching,
		refresh: () => void read.refetch(),
		/** Why the engine did not answer, in its own words. */
		refusal: read.isError
			? (queryRefusal(read.error)?.reason ?? describeRrdError(read.error))
			: null,
	};
}

export type RowPage = ReturnType<typeof useRowPage>;
