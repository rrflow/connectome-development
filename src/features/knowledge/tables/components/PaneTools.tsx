import { Divider, Group, Text } from "@mantine/core";
import { iconFilter, iconPlus, iconRefresh, iconServer } from "~/shared/assets/icons";
import { formatCount } from "~/shared/lib/format";
import { plural } from "~/shared/lib/text";
import { ActionButton } from "~/shared/ui/controls/ActionButton";
import { Icon } from "~/shared/ui/icon/Icon";
import type { useRecordActions } from "../hooks/useRecordActions";
import type { ExplorerTable, RowPage } from "../hooks/useRowPage";
import { SelectionMenu } from "./SelectionMenu";

export interface PaneToolsProps {
	table: ExplorerTable;
	page: RowPage;
	actions: ReturnType<typeof useRecordActions>;
	/** Makes a record, when this table can be written to. */
	onCreate?: () => void;
}

/** What can be done with the table that is open, and how many rows it shows. */
export function PaneTools({ table, page, actions, onCreate }: PaneToolsProps) {
	const { selection, filter, count } = page;
	return (
		<Group wrap="nowrap">
			{selection.rows.size > 0 && (
				<>
					<SelectionMenu
						selection={selection}
						onCopyIds={() => actions.copyIds(selection.chosen)}
						onCopyJson={() => actions.copyJson(selection.chosen)}
						onRetire={() =>
							actions.retireRows(table, selection.chosen, {
								title: "Retire records",
								description: `The ${selection.chosen.length} selected records are retired from now. Their earlier versions stay in the engram's history.`,
								commitLabel: "Retire records",
							})
						}
					/>
					<Divider orientation="vertical" />
				</>
			)}
			{onCreate && (
				<ActionButton
					label="Create record"
					onClick={onCreate}
				>
					<Icon path={iconPlus} />
				</ActionButton>
			)}
			<ActionButton
				label="Refresh records"
				onClick={page.refresh}
			>
				<Icon path={iconRefresh} />
			</ActionButton>
			<ActionButton
				label={filter === null ? "Filter records" : "Hide filter"}
				onClick={() => page.setFilter(filter === null ? "" : null)}
			>
				<Icon path={iconFilter} />
			</ActionButton>
			<Divider orientation="vertical" />
			<Group
				gap="xs"
				wrap="nowrap"
			>
				<Icon path={iconServer} />
				<Text lineClamp={1}>
					{page.isPending && page.readable
						? "loading..."
						: `${formatCount(count)} ${plural(count, "row")}`}
				</Text>
			</Group>
		</Group>
	);
}
