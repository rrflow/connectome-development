import { Box, Center, Divider, Stack, Text } from "@mantine/core";
import { useLayoutEffect, useMemo, useState } from "react";
import { iconTable } from "~/shared/assets/icons";
import { Pagination } from "~/shared/ui/controls/Pagination";
import { usePagination } from "~/shared/ui/controls/usePagination";
import { Icon } from "~/shared/ui/icon/Icon";
import type { ColumnSort } from "~/shared/ui/table/columns";
import { sortRows, withLocation } from "~/shared/ui/table/columns";
import { DataTable } from "~/shared/ui/table/DataTable";
import { type PreviewProps, runNote } from "./preview";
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

/** One query's rows as a table: typed cells, sortable columns, pages, rows that open in the inspector. */
export function TablePreview({ runs, selected }: PreviewProps) {
	const run = runs[selected];
	const rows = run?.result?.rows ?? [];
	const pagination = usePagination();
	const [sort, setSort] = useState<ColumnSort | null>(null);

	const columns = useMemo(() => {
		const all = run?.result?.columns ?? [];
		return withLocation([
			"identity",
			...LEADING.filter((column) => all.includes(column)),
			...all.filter((column) => !LEADING.includes(column)),
		]);
	}, [run]);

	const ordered = useMemo(
		() => (sort ? sortRows(rows, sort[0], sort[1] === "desc") : rows),
		[rows, sort],
	);

	useLayoutEffect(() => {
		pagination.setTotal(rows.length);
	}, [pagination.setTotal, rows.length]);

	if (!run) return null;

	const start = (pagination.currentPage - 1) * pagination.pageSize;
	const page = ordered.slice(start, start + pagination.pageSize);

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
					c={run.program ? undefined : "red"}
					ff="mono"
					style={{ whiteSpace: "pre-wrap" }}
				>
					{runNote(run)}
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
					<Box
						flex={1}
						pos="relative"
						mih={120}
					>
						<DataTable
							rows={page}
							columns={columns}
							sorting={sort}
							onSortingChange={setSort}
						/>
					</Box>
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
