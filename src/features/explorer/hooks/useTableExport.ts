import dayjs from "dayjs";
import { adapter } from "~/adapter";
import { type TableDeclaration, writeFamily } from "~/rrflow/client/mutations";
import { countTable, readTable } from "~/rrflow/client/read-table";
import { rowSource } from "~/rrflow/client/row-query";
import { describeRrdError } from "~/rrflow/runtime";
import { formatCount } from "~/shared/lib/format";
import { showErrorNotification, showInfo, showWarning } from "~/shared/util/text/helpers";
import { EXPORT_FORMATS, type ExportFormat, exportRow, exportText } from "../services/table-export";
import { useExplorerWorkspace } from "./useExplorerWorkspace";

/**
 * Saves every current row of a table to a file the Import rows tab reads
 * back. The engine counts the rows, then they are read in windows at one
 * valid time, so the file is one consistent picture of the table.
 */
export function useTableExport() {
	const { client } = useExplorerWorkspace();

	return async (table: TableDeclaration, format: ExportFormat) => {
		const source = rowSource(table.model);
		const family = writeFamily(table.model);
		const kind = EXPORT_FORMATS.find((entry) => entry.format === format);
		if (!source || !family || !kind) {
			showWarning({
				title: "Export table",
				subtitle: `Connectome cannot read ${table.name}'s rows as records or relations, so it cannot export them.`,
			});
			return;
		}
		try {
			const now = Date.now();
			const counted = await countTable(client, source, table.name, now);
			if (counted === undefined) throw new Error(`The engine did not count ${table.name}.`);
			const rows = await readTable(client, source, table.name, counted);
			const text = exportText(
				rows.map((row) => exportRow(row, family)),
				format,
			);
			const saved = await adapter.saveFile(
				`Export ${table.name}`,
				`${table.name}-${dayjs(now).format("YYYY-MM-DD")}.${kind.extension}`,
				[{ name: `${kind.label} file`, extensions: [kind.extension] }],
				() => new Blob([text], { type: "text/plain" }),
			);
			if (!saved) return;
			showInfo({
				title: `Exported ${table.name}`,
				subtitle:
					rows.length === counted.total
						? `${formatCount(rows.length)} rows as ${kind.label}`
						: `${formatCount(rows.length)} of the ${formatCount(counted.total)} rows the engine counted; the read stopped short of the count`,
			});
		} catch (failure) {
			showErrorNotification({
				title: `Export of ${table.name} failed`,
				content: describeRrdError(failure),
			});
		}
	};
}
