/**
 * The guide's articles: what each documented request is for, in the order a
 * reader needs them. The requests come from the engine contract through the
 * native layer; an article whose request the table's model does not support
 * is simply absent, so the guide never shows a request that would be refused.
 */
import type { RrdDocumentedCall } from "./documented-calls.ts";

export interface GuideArticle {
	/** The documented request's topic. */
	topic: string;
	title: string;
	/** What the request does and what a reader takes from its answer. */
	body: (table: string) => string;
}

export const GUIDE_ARTICLES: GuideArticle[] = [
	{
		topic: "session",
		title: "Open a session",
		body: () =>
			"Every read and write is sent inside a session. Open one with the engram's API key; the answer holds the session id and a bearer token, which the requests below send in their headers. A session ends when it is idle longer than its limit.",
	},
	{
		topic: "schema",
		title: "Read the schema",
		body: (table) =>
			`The schema lists every table with its model and declared properties, as of one committed revision. It is where ${table} and its properties come from on this page.`,
	},
	{
		topic: "rows",
		title: "Read rows",
		body: (table) =>
			`An rrflowQL query reads ${table} as it was valid at one time and known at one point in the engine's history. KNOWN HEAD is the newest committed state. PROJECT * returns every property.`,
	},
	{
		topic: "fields",
		title: "Select properties",
		body: () =>
			"Name the properties to return in PROJECT. The engine reads only what the query names.",
	},
	{
		topic: "filter",
		title: "Filter with a parameter",
		body: () =>
			"A value never goes into the query text. Write a $name in the query and send its value in parameters, typed as the contract types it; the engine refuses a query whose parameter is missing.",
	},
	{
		topic: "search-index",
		title: "Index a property for full-text search",
		body: (table) =>
			`A BM25 index keeps word postings for one text property of ${table}, updated in the same commit as every write. Ensuring it again with the same definition changes nothing. full_text sets the analysis: lowercase Unicode words of 1 to 40 characters here, with optional ASCII folding, stop words and an English stemmer, and the BM25 constants k1 and b in millionths.`,
	},
	{
		topic: "search",
		title: "Search by words",
		body: () =>
			"MATCH ranks the rows whose text holds any of the words, best first, so ORDER BY is refused with it; MATCH ALL keeps only rows holding every word. Each row comes back with _score, the _matched_terms and a _highlight that marks them. A query holds one MATCH, joined to the rest of WHERE by AND.",
	},
	{
		topic: "live",
		title: "Follow changes with a live poll",
		body: (table) =>
			`A live poll runs a read of ${table} at two points in history and answers with the rows added, updated (before and after) and removed between them. From after_cursor 0 it is the baseline: every current row is added. Send the answer's through_cursor as the next after_cursor, with its result_identity_version, to get only what changed since. wait_timeout_ms holds the poll open for up to 5 seconds until something commits; a change larger than max_delta_rows is refused, not cut short.`,
	},
	{
		topic: "write-begin",
		title: "Write a record: begin",
		body: () =>
			"A write is three requests against one transaction. Begin opens it and answers with its transaction_id, which goes into the path of the next two.",
	},
	{
		topic: "write-preview",
		title: "Write a record: preview",
		body: (table) =>
			`Preview sends the mutations and writes nothing. The engine checks them against ${table}'s schema and answers with what they would change and an operation_sha256 over exactly that.`,
	},
	{
		topic: "write-commit",
		title: "Write a record: commit",
		body: () =>
			"Commit repeats the previewed mutations and names the previewed operation_sha256, so what is written is what was shown. It needs a deadline and an idempotency key: sent twice with the same key, it is applied once.",
	},
];

export interface GuideEntry {
	article: GuideArticle;
	call: RrdDocumentedCall;
}

/** The articles that have a request for this table, in reading order. */
export function guideEntries(calls: RrdDocumentedCall[]): GuideEntry[] {
	return GUIDE_ARTICLES.flatMap((article) => {
		const call = calls.find((candidate) => candidate.topic === article.topic);
		return call ? [{ article, call }] : [];
	});
}

/** A table the page can document: one the engine reads by rows. */
const ROW_MODELS = new Set([
	"document",
	"relational",
	"graph_node",
	"key_value",
	"reasoning_record",
	"lifecycle_record",
	"graph_relation",
	"event",
	"lifecycle_event",
	"reasoning_event",
	"geo",
]);

/** The tables offered in the picker, by name, and the one shown first. */
export function documentedTables(
	tables: { name: string; model: string }[],
	remembered: string,
): { names: string[]; selected: string | null } {
	const names = tables
		.filter((table) => ROW_MODELS.has(table.model))
		.map((table) => table.name)
		.sort((left, right) => left.localeCompare(right));
	return { names, selected: names.includes(remembered) ? remembered : (names[0] ?? null) };
}
