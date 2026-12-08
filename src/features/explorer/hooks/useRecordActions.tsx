import type { ContextMenuItemOptions } from "mantine-contextmenu";
import { useState } from "react";
import { Icon } from "~/components/Icon";
import { useInspector } from "~/providers/Inspector";
import {
	editableProperties,
	MAX_CHANGE_MUTATIONS,
	retire,
	type TableDeclaration,
	writeFamily,
} from "~/rrflow/client/mutations";
import { plainRow } from "~/rrflow/client/query-values";
import { parseReference, referenceQuery } from "~/rrflow/client/references";
import type { RrdQueryRowView } from "~/rrflow/session";
import { iconCopy, iconDelete, iconEdit, iconQuery, iconSearch } from "~/shared/assets/icons";
import { ChangeModal } from "~/shared/ui/change/ChangeModal";
import { useChange } from "~/shared/ui/change/useChange";
import { showInfo } from "~/shared/util/text/helpers";
import { useConfigStore } from "~/shell/stores/config";
import {
	READ_LIMIT,
	readCount,
	rowSource,
	tableCountQuery,
	tableRowsQuery,
} from "../services/row-query";
import { useExplorerWorkspace } from "./useExplorerWorkspace";

interface Pending {
	title: string;
	description: string;
	commitLabel: string;
}

const keyOf = (row: RrdQueryRowView) => {
	const reference = parseReference(row.identity);
	return reference ? `${reference.kind}:${reference.id}` : row.identity;
};

/**
 * What the Explorer does with rows: open, copy, query, edit, duplicate and
 * retire them. Every write goes through the engine's preview, shown in a
 * modal, and is written only when committed there.
 */
export function useRecordActions() {
	const { client, connection, open } = useExplorerWorkspace();
	const change = useChange(client);
	const [pending, setPending] = useState<Pending | null>(null);

	const queryInTab = (name: string, query: string) => {
		useConfigStore.getState().addQueryTab(connection, {
			type: "config",
			name,
			query: `${query};\n`,
		});
		open("workbench/query");
	};

	const copyIds = (rows: RrdQueryRowView[]) => {
		navigator.clipboard.writeText(rows.map(keyOf).join("\n"));
		showInfo({
			title: rows.length === 1 ? "Record ID copied" : "Record IDs copied",
			subtitle: rows.length === 1 ? keyOf(rows[0]) : `${rows.length} records`,
		});
	};

	const copyJson = (rows: RrdQueryRowView[]) => {
		const plain = rows.map(plainRow);
		navigator.clipboard.writeText(
			JSON.stringify(rows.length === 1 ? plain[0] : plain, null, 2),
		);
		showInfo({
			title: "Record contents copied",
			subtitle: rows.length === 1 ? keyOf(rows[0]) : `${rows.length} records`,
		});
	};

	const retireRows = (table: TableDeclaration, rows: RrdQueryRowView[], what: Pending) => {
		setPending(what);
		if (rows.length > MAX_CHANGE_MUTATIONS) {
			change.fail(
				`One change retires at most ${MAX_CHANGE_MUTATIONS} records; ${rows.length} are selected.`,
			);
			return;
		}
		const now = Date.now();
		const mutations = rows.flatMap((row) => {
			const reference = parseReference(row.identity);
			return reference
				? [retire(table.model, { kind: reference.kind, id: reference.id }, now)]
				: [];
		});
		change.propose(mutations);
	};

	/**
	 * Retires every row of a table, when one change can hold them all. The
	 * engine counts the rows first; the rows are then read in windows.
	 */
	const clearTable = async (table: TableDeclaration) => {
		const source = rowSource(table.model);
		const what = {
			title: "Clear table",
			description: `Every record of ${table.name} is retired from now. Earlier versions stay in the engram's history.`,
			commitLabel: "Clear table",
		};
		setPending(what);
		if (!source) {
			change.fail(
				`Connectome has no row read for ${table.name}, so it cannot list what to retire.`,
			);
			return;
		}
		try {
			const now = Date.now();
			const total = readCount(
				await client.query(tableCountQuery(source, table.name, "", now)),
			);
			if (total === undefined) {
				change.fail(
					`The engine did not count ${table.name}, so it cannot be cleared here.`,
				);
				return;
			}
			if (total > MAX_CHANGE_MUTATIONS) {
				change.fail(
					`${table.name} holds ${total} records. One change retires at most ${MAX_CHANGE_MUTATIONS}, and the engine has no retire-by-table, so it cannot be cleared here.`,
				);
				return;
			}
			const rows: RrdQueryRowView[] = [];
			while (rows.length < total) {
				const view = await client.query(
					tableRowsQuery(source, table.name, "", READ_LIMIT, now, undefined, rows.length),
				);
				if (view.returned_rows === 0) break;
				rows.push(...view.rows);
			}
			retireRows(table, rows, what);
		} catch (failure) {
			change.fail(failure instanceof Error ? failure.message : String(failure));
		}
	};

	const rowMenu = (table: TableDeclaration, row: RrdQueryRowView): ContextMenuItemOptions[] => {
		const reference = parseReference(row.identity);
		const family = writeFamily(table.model);
		if (!reference) return [];
		return [
			{
				key: "inspect",
				title: "Inspect record",
				icon: <Icon path={iconSearch} />,
				onClick: () => useInspector.getState().inspect(reference),
			},
			{
				key: "edit",
				title: "Edit record",
				icon: <Icon path={iconEdit} />,
				disabled: !family,
				onClick: () => useInspector.getState().edit(reference),
			},
			{
				key: "duplicate",
				title: "Duplicate record",
				icon: <Icon path={iconCopy} />,
				disabled: !family,
				onClick: () =>
					family &&
					useInspector.getState().create(table.name, editableProperties(row, family)),
			},
			{ key: "divider-1" },
			{ key: "copy-id", title: "Copy record ID", onClick: () => copyIds([row]) },
			{ key: "copy-json", title: "Copy as JSON", onClick: () => copyJson([row]) },
			{
				key: "query",
				title: "Query this record",
				icon: <Icon path={iconQuery} />,
				onClick: () =>
					queryInTab(`${reference.kind}:${reference.id}`, referenceQuery(reference)),
			},
			{ key: "divider-2" },
			{
				key: "retire",
				title: "Retire record",
				color: "pink.7",
				icon: <Icon path={iconDelete} />,
				onClick: () =>
					retireRows(table, [row], {
						title: "Retire record",
						description: `${reference.kind}:${reference.id} is retired from now. Its earlier versions stay in the engram's history.`,
						commitLabel: "Retire",
					}),
			},
		];
	};

	const modal = (
		<ChangeModal
			opened={pending !== null}
			title={pending?.title ?? ""}
			description={pending?.description}
			change={change}
			commitLabel={pending?.commitLabel ?? "Commit"}
			onClose={() => setPending(null)}
		/>
	);

	return { rowMenu, retireRows, clearTable, copyIds, copyJson, queryInTab, modal };
}
