import { Group, Table, Text, Tooltip, UnstyledButton } from "@mantine/core";
import { type ColumnIndex, indexHint } from "~/rrflow/client/query-indexes";
import { iconChevronDown, iconChevronUp, iconIndex } from "~/shared/assets/icons";
import { Icon } from "../icon/Icon";

const ARIA_SORT = { asc: "ascending", desc: "descending" } as const;

export interface ColumnHeaderProps {
	column: string;
	/** How the rows are ordered by this column, when they are. */
	sorted?: "asc" | "desc";
	/** Orders by it, the other way round, then not at all. None when it cannot be ordered by. */
	onSort?: () => void;
	/** The query indexes that cover it. */
	indexes?: ColumnIndex[];
}

/** A column's name, which orders the rows when it is pressed. */
export function ColumnHeader({ column, sorted, onSort, indexes }: ColumnHeaderProps) {
	const head = (
		<Group
			wrap="nowrap"
			gap="xs"
		>
			<Text
				span
				fw={700}
			>
				{column}
			</Text>
			{indexes && (
				<Tooltip
					label={`Indexed: ${indexHint(indexes)}`}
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
			{sorted && (
				<Icon
					path={sorted === "asc" ? iconChevronDown : iconChevronUp}
					c="obsidian.3"
				/>
			)}
		</Group>
	);
	return (
		<Table.Th aria-sort={sorted && ARIA_SORT[sorted]}>
			{onSort ? (
				<UnstyledButton
					w="100%"
					title="Sort by this column"
					onClick={onSort}
				>
					{head}
				</UnstyledButton>
			) : (
				head
			)}
		</Table.Th>
	);
}
