import type { ContextMenuItemOptions } from "mantine-contextmenu";
import { writeFamily } from "~/rrflow/client/mutations";
import { rowSource, tableRowsQuery } from "~/rrflow/client/row-query";
import {
	iconAPI,
	iconDelete,
	iconDownload,
	iconModel,
	iconPlus,
	iconQuery,
	iconTable,
	iconUpload,
} from "~/shared/assets/icons";
import { Icon } from "~/shared/ui/icon/Icon";
import { useInspector } from "~/shared/ui/inspector/store";
import { EXPORT_FORMATS } from "../services/table-export";
import { useExplorerWorkspace } from "./useExplorerWorkspace";
import type { useRecordActions } from "./useRecordActions";
import type { ExplorerTable } from "./useRowPage";
import { useTableExport } from "./useTableExport";

/** How many rows the query that is opened for a table asks for. */
const QUERIED_ROWS = 50;
const REMOVES = "pink.7";

export interface TableMenuOptions {
	tables: ExplorerTable[];
	actions: ReturnType<typeof useRecordActions>;
	onOpen: (table: string) => void;
	onDefinition: (table: string) => void;
	onDrop: (table: string) => void;
}

/** What a table's menu offers: above Pin what reads it, below Pin what changes it. */
export function useTableMenu(options: TableMenuOptions) {
	const { tables, actions, onOpen, onDefinition, onDrop } = options;
	const { open } = useExplorerWorkspace();
	const exportTable = useTableExport();
	const find = (name: string) => tables.find((table) => table.name === name);
	const schema = (tab: string, name: string) =>
		open(`knowledge/models?tab=${tab}&table=${encodeURIComponent(name)}`);

	const reading = (name: string): ContextMenuItemOptions[] => {
		const table = find(name);
		const source = table && rowSource(table.model);
		return [
			{
				key: "open",
				title: "View records",
				icon: <Icon path={iconTable} />,
				onClick: () => onOpen(name),
			},
			{
				key: "new",
				title: "Create new record",
				icon: <Icon path={iconPlus} />,
				disabled: !table || !writeFamily(table.model),
				onClick: () => useInspector.getState().create(name),
			},
			{
				key: "query",
				title: "Query this table",
				icon: <Icon path={iconQuery} />,
				disabled: !source,
				onClick: () => {
					if (source) {
						actions.queryInTab(name, tableRowsQuery(source, name, "", QUERIED_ROWS));
					}
				},
			},
		];
	};

	const changing = (name: string): ContextMenuItemOptions[] => {
		const table = find(name);
		const disabled = !table || !writeFamily(table.model);
		return [
			{
				key: "definition",
				title: "Show definition",
				icon: <Icon path={iconAPI} />,
				onClick: () => onDefinition(name),
			},
			{
				key: "design",
				title: "Design table",
				icon: <Icon path={iconModel} />,
				onClick: () => schema("design", name),
			},
			{
				key: "export",
				title: "Export table",
				icon: <Icon path={iconDownload} />,
				disabled,
				items: EXPORT_FORMATS.map(({ format, label }) => ({
					key: `export-${format}`,
					title: `As ${label}`,
					onClick: () => {
						if (table) void exportTable(table, format);
					},
				})),
			},
			{
				key: "import",
				title: "Import rows",
				icon: <Icon path={iconUpload} />,
				disabled,
				onClick: () => schema("import", name),
			},
			{ key: "removing" },
			{
				key: "clear",
				title: "Clear table",
				color: REMOVES,
				icon: <Icon path={iconDelete} />,
				disabled,
				onClick: () => {
					if (table) void actions.clearTable(table);
				},
			},
			{
				key: "drop",
				title: "Remove table",
				color: REMOVES,
				icon: <Icon path={iconDelete} />,
				onClick: () => onDrop(name),
			},
		];
	};

	return { reading, changing };
}
