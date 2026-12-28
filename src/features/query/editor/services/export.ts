import dayjs from "dayjs";
import { unparse } from "papaparse";
import type { QueryTab } from "~/config/model/queries";
import { adapter } from "~/platform/current-adapter";
import { parameterNames, parseParameters } from "~/rrflow/client/query-parameters";
import { type PlainValue, plainRow } from "~/rrflow/client/query-values";
import type { RrdSavedArtifactView, RrdSessionClient } from "~/rrflow/session";
import { slugify } from "~/shared/lib/text";
import type { QueryRun } from "../state/results";

const CSV = { name: "CSV File", extensions: ["csv"] };

/** A cell as CSV holds it: nested values as their JSON. */
const cell = (value: PlainValue) =>
	value !== null && typeof value === "object" ? JSON.stringify(value) : value;

/** A run's rows as CSV, identity first. */
export function csvOf(run: QueryRun): string {
	const rows = (run.result?.rows ?? []).map((row) =>
		Object.fromEntries(
			Object.entries(plainRow(row)).map(([name, value]) => [name, cell(value)]),
		),
	);
	return unparse(rows);
}

/** Saves a run's rows as CSV where the person chooses; false when cancelled. */
export function saveCsv(tab: QueryTab, run: QueryRun): Promise<boolean> {
	const name = `${slugify(tab.name ?? "query")}-${dayjs().format("YYYY-MM-DD")}.csv`;
	return adapter.saveFile(
		"Save the rows as CSV",
		name,
		[CSV],
		() => new Blob([csvOf(run)], { type: "text/csv" }),
	);
}

/**
 * Has the engine write a run's query as Parquet, then saves the file where the
 * person chooses; null when cancelled. The engine runs the query again and
 * refuses one whose result is too large to export.
 */
export async function saveParquet(
	client: RrdSessionClient,
	tab: QueryTab,
	run: QueryRun,
): Promise<RrdSavedArtifactView | null> {
	const parsed = parseParameters(tab.variables);
	const all = parsed.ok ? parsed.parameters : {};
	const parameters = Object.fromEntries(
		parameterNames(run.query)
			.filter((name) => name in all)
			.map((name) => [name, all[name]]),
	);
	const exported = await client.exportQuery(run.query, parameters);
	return client.saveArtifact(exported.artifact.handle);
}
