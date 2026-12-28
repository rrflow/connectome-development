/*
 * The queries a person keeps: the open tabs of a project, what was run in it,
 * and the ones saved by name for every project.
 */
import { type } from "arktype";

/** How a tab shows what its queries answered. */
export const ResultMode = type("'combined' | 'single' | 'table' | 'graph' | 'live' | 'plan'");
/** How the combined result shows a query that returned no rows. */
export const EmptyResultMode = type("'show' | 'hide' | 'collapse'");

export const QueryTab = type({
	id: "string",
	/** A `file` tab is a file on this machine; its `query` is the file's path. */
	type: "'config' | 'file' = 'config'",
	query: "string = ''",
	"name?": "string",
	/** The variables as their JSON text. */
	variables: "string = '{}'",
	resultMode: ResultMode.default("combined"),
	emptyResultMode: EmptyResultMode.default("show"),
	showVariables: "boolean = false",
}).onUndeclaredKey("delete");

export const HistoryQuery = type({
	id: "string",
	query: "string",
	timestamp: "number",
	"origin?": "string",
}).onUndeclaredKey("delete");

export const SavedQuery = type({
	id: "string",
	query: "string",
	name: "string",
	tags: type("string[]").default(() => []),
}).onUndeclaredKey("delete");

export type ResultMode = typeof ResultMode.infer;
export type EmptyResultMode = typeof EmptyResultMode.infer;
export type QueryTab = typeof QueryTab.infer;
export type QueryType = QueryTab["type"];
export type HistoryQuery = typeof HistoryQuery.infer;
export type SavedQuery = typeof SavedQuery.infer;
