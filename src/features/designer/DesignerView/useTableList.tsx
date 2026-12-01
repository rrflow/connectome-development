import { Icon } from "~/components/Icon";
import type { TablesPaneProps } from "~/components/TablesPane";
import { useConnectionAndView } from "~/hooks/app/routing";
import { useConnection, useIsConnected } from "~/hooks/connection/connection";
import { useHasSchemaAccess, useTables } from "~/hooks/connection/schema";
import { useRequireDatabase } from "~/modals/require-database";
import { showTableDefinitionModal } from "~/modals/table-definition";
import { useConfirmation } from "~/providers/Confirmation";
import { clearInheritedTable, removeInheritedTable } from "~/providers/Designer/helpers";
import { iconAPI, iconDelete, iconReset } from "~/shared/assets/icons";
import { TABLE_VARIANT_ICONS } from "~/shared/config/constants";
import type { TableVariant } from "~/shared/types";
import { getTableVariant } from "~/shared/util/connection/schema";
import { RecordsChangedEvent } from "~/shared/util/platform/global-events";
import { useConfigStore } from "~/shell/stores/config";
import { useInterfaceStore } from "~/shell/stores/interface";

const VARIANT_ORDER: TableVariant[] = ["normal", "view", "relation"];

type TableList = Pick<
	TablesPaneProps,
	"tables" | "pinned" | "onTogglePin" | "emptyText" | "searchable" | "newTable" | "onTableActions"
>;

/** The inherited connection's tables for the Designer's list, with their pins and actions. */
export function useTableList(): TableList {
	const [connection] = useConnectionAndView();
	const schema = useTables();
	const isConnected = useIsConnected();
	const hasAccess = useHasSchemaAccess();
	const pinned = useConnection((c) => c?.pinnedTables ?? []);
	const toggleTablePin = useConfigStore((s) => s.toggleTablePin);
	const openTableCreator = useRequireDatabase(useInterfaceStore.getState().openTableCreator);

	const removeTable = useConfirmation({
		message:
			"You are about to remove this table and all data contained within it. This action cannot be undone.",
		confirmText: "Remove",
		skippable: true,
		onConfirm: (table: string) => removeInheritedTable(table),
	});

	const clearTable = useConfirmation({
		message: "You are about to clear all records in this table. This action cannot be undone.",
		confirmText: "Clear",
		skippable: true,
		onConfirm: async (table: string) => {
			await clearInheritedTable(table);
			RecordsChangedEvent.dispatch(null);
		},
	});

	return {
		tables: schema.map((table) => {
			const variant = getTableVariant(table);
			return {
				name: table.schema.name,
				icon: TABLE_VARIANT_ICONS[variant],
				order: VARIANT_ORDER.indexOf(variant),
			};
		}),
		pinned,
		onTogglePin: (table) => connection && toggleTablePin(connection, table),
		emptyText: !isConnected
			? "Not connected"
			: hasAccess
				? "No tables found"
				: "Unsupported auth mode",
		searchable: isConnected,
		newTable: { label: "New table", disabled: !isConnected, onClick: openTableCreator },
		onTableActions: (table) => [
			{
				key: "definition",
				title: "Show definition",
				icon: <Icon path={iconAPI} />,
				onClick: () => showTableDefinitionModal(table),
			},
			{ key: "divider-2" },
			{
				key: "clear",
				title: "Clear table",
				color: "pink.7",
				icon: <Icon path={iconReset} />,
				onClick: () => clearTable(table),
			},
			{
				key: "remove",
				title: "Remove table",
				color: "pink.7",
				icon: <Icon path={iconDelete} />,
				onClick: () => removeTable(table),
			},
		],
	};
}
