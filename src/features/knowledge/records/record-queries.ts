/**
 * The rrflowQL the Records view writes for a person: one record, what it
 * links to, and a first query for a table.
 */
import type { RrdNodeView } from "~/rrflow/session";

/** Default row bound for console queries; the engram's query budget still applies. */
export const CONSOLE_ROW_LIMIT = 50;
export const TRAVERSAL_DEPTH = 2;

export function recordQuery(node: RrdNodeView): string {
	return `FROM record:${node.kind} AT VALID ${Date.now()} KNOWN HEAD WHERE id = "${node.key}" PROJECT *`;
}

export function traversalQuery(node: RrdNodeView, relation: string): string {
	return `FROM traverse:${relation} START ${node.kind}:${node.key} DIRECTION OUTGOING DEPTH ${TRAVERSAL_DEPTH} AT VALID ${Date.now()} KNOWN HEAD PROJECT node_id, depth, path`;
}

export function defaultQuery(tables: string[], fallbackKind: string | undefined): string {
	const table = tables[0] ?? fallbackKind;
	return table
		? `FROM record:${table} AT VALID ${Date.now()} KNOWN HEAD PROJECT * LIMIT ${CONSOLE_ROW_LIMIT}`
		: "";
}
