import { readScript, type ScriptQuery } from "~/rrflow/ql/script";

/** A longer query is run, but not kept in the history. */
const MAX_HISTORY_QUERY_LENGTH = 7500;

/** CodeMirror supplies the same anchor and head in a live view and a saved tab. */
type Range = { anchor: number; head: number };

export function queriesToRun(source: string, ranges: readonly Range[]): ScriptQuery[] {
	if (ranges.length === 0 || (ranges.length === 1 && ranges[0].anchor === ranges[0].head)) {
		return readScript(source).queries;
	}
	let whole: ScriptQuery[] | undefined;
	return ranges.flatMap(({ anchor, head }) => {
		if (anchor === head) {
			whole ??= readScript(source).queries;
			const query = whole.find((q) => q.from <= head && head <= q.to);
			return query ? [query] : [];
		}
		const from = Math.min(anchor, head);
		return readScript(source.slice(from, Math.max(anchor, head))).queries.map((query) => ({
			...query,
			from: query.from + from,
			to: query.to + from,
		}));
	});
}

/** The project remembers the text submitted to RRD, including statement boundaries. */
export function historyText(queries: readonly ScriptQuery[]): string | null {
	const text = queries.map((query) => query.text).join(";\n");
	return text.length <= MAX_HISTORY_QUERY_LENGTH ? text : null;
}
