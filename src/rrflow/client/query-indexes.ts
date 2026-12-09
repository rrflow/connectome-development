/*
 * Which columns of a table a query index covers, read from the index's own
 * definition query as the engine lists it (rrd_storage query_indexes). The
 * engine writes a definition in its canonical form,
 * `FROM family:kind AT VALID n KNOWN HEAD [WHERE …] PROJECT a, b`, and an
 * index covers the fields it projects. Pure, so
 * `scripts/test-query-indexes.mjs` checks it without a window.
 */

/** One query index as the engine lists it (rrd_storage query_indexes). */
export interface RrdQueryIndexView {
	index_id: string;
	kind: string;
	state: string;
	generation: number;
	artifact_rows: number | null;
	definition_query: string;
}

/** A query index for the engine to define, exactly as the designer wrote it. */
export interface RrdQueryIndexEnsureRequest {
	index_id: string;
	definition_query: string;
	kind: "scalar" | "count" | "geo" | "materialized_view" | "aggregate_count" | "bm25";
	unique: boolean;
}

/** The index the engine defined, as it lists it. */
export interface RrdQueryIndexEnsuredView {
	index: RrdQueryIndexView;
	idempotent_replay: boolean;
	selected_versions: number;
}

/** The parts of a listed query index this reads. */
export interface ListedQueryIndex {
	index_id: string;
	kind: string;
	state: string;
	definition_query: string;
}

/** One index covering a column, as a header names it. */
export interface ColumnIndex {
	id: string;
	kind: string;
	state: string;
	/** The definition's WHERE, when the index covers only some rows. */
	where: string | null;
}

const SOURCE = /^\s*FROM\s+(\w+):(\S+)/i;
const PROJECT = /\sPROJECT\s+(.+?)(?=\s+(?:ORDER\s+BY|LIMIT|OFFSET|EXPLAIN)\b|\s*;|\s*$)/i;
const WHERE = /\sWHERE\s+(.+?)(?=\s+(?:NEAREST|PROJECT)\b)/i;

/** The family, kind, fields and WHERE of one definition, or null when it is not one. */
export function indexDefinition(
	query: string,
): { family: string; kind: string; fields: string[]; where: string | null } | null {
	const source = SOURCE.exec(query);
	const project = PROJECT.exec(query);
	if (!source || !project) return null;
	const projected = project[1].trim();
	return {
		family: source[1].toLowerCase(),
		kind: source[2],
		fields:
			projected === "*"
				? []
				: projected
						.split(",")
						.map((field) => field.trim())
						.filter(Boolean),
		where: WHERE.exec(query)?.[1].trim() ?? null,
	};
}

/**
 * The indexes covering each column of `family:kind`, by column name. A count
 * index (PROJECT *) covers no column, so it marks none.
 */
export function indexedColumns(
	indexes: readonly ListedQueryIndex[],
	family: string,
	kind: string,
): Map<string, ColumnIndex[]> {
	const columns = new Map<string, ColumnIndex[]>();
	for (const index of indexes) {
		const definition = indexDefinition(index.definition_query);
		if (!definition || definition.family !== family.toLowerCase() || definition.kind !== kind)
			continue;
		for (const field of definition.fields) {
			const entry: ColumnIndex = {
				id: index.index_id,
				kind: index.kind,
				state: index.state,
				where: definition.where,
			};
			columns.set(field, [...(columns.get(field) ?? []), entry]);
		}
	}
	return columns;
}

/** The text a header's marker shows on hover. */
export function indexHint(indexes: readonly ColumnIndex[]): string {
	return indexes
		.map(
			(index) =>
				`${index.id} (${index.kind.replaceAll("_", " ")}, ${index.state})${index.where ? ` where ${index.where}` : ""}`,
		)
		.join("; ");
}

/** One query index defined over a table, as the table's definition lists it. */
export interface TableIndex {
	id: string;
	kind: string;
	state: string;
	generation: number;
	/** Rows the built index holds; null until the engine reports a build. */
	rows: number | null;
	/** The projected fields; empty for a count index (PROJECT *). */
	fields: string[];
	where: string | null;
	definition: string;
}

/**
 * The query indexes defined over `family:kind`, in the order the engine lists
 * them, including count indexes that cover no column.
 */
export function tableIndexes(
	indexes: readonly (ListedQueryIndex & { generation: number; artifact_rows: number | null })[],
	family: string,
	kind: string,
): TableIndex[] {
	const found: TableIndex[] = [];
	for (const index of indexes) {
		const definition = indexDefinition(index.definition_query);
		if (!definition || definition.family !== family.toLowerCase() || definition.kind !== kind)
			continue;
		found.push({
			id: index.index_id,
			kind: index.kind,
			state: index.state,
			generation: index.generation,
			rows: index.artifact_rows,
			fields: definition.fields,
			where: definition.where,
			definition: index.definition_query,
		});
	}
	return found;
}

/** The index kinds the designer defines. The engine names each one. */
export type DesignedIndexKind = "scalar" | "bm25" | "count";

/** What the designer's form chooses for a new index. */
export interface IndexDraft {
	kind: DesignedIndexKind;
	/** The fields it covers; a count index covers none. */
	fields: string[];
	/** An optional rrflowQL condition, the rows the index holds. */
	where: string;
}

/**
 * The definition the engine is sent for a draft, in its canonical form. The
 * engine parses and checks it; this only writes it out, built at `validAt`.
 */
export function indexDefinitionText(
	family: string,
	kind: string,
	draft: IndexDraft,
	validAt: number,
): string {
	const where = draft.where.trim();
	const projected = draft.kind === "count" ? "*" : draft.fields.join(", ");
	return `FROM ${family}:${kind} AT VALID ${validAt} KNOWN HEAD${where ? ` WHERE ${where}` : ""} PROJECT ${projected}`;
}

/** A name for a draft that the engine's identifier rules accept. */
export function suggestedIndexName(kind: string, draft: IndexDraft): string {
	const covers = draft.kind === "count" ? "rows" : draft.fields.join("-") || "fields";
	const suffix = draft.kind === "bm25" ? "words" : draft.kind;
	const name = `${kind}-${covers}-${suffix}`.toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
	return /^[a-z0-9]/.test(name) ? name : `index-${name}`;
}

/** The property names a table declares, which an index may cover. */
export function indexableFields(properties: Record<string, unknown>): string[] {
	const names = new Set<string>();
	for (const part of ["record", "relation", "event"]) {
		const declared = (properties[part] as { properties?: Record<string, unknown> } | null)
			?.properties;
		for (const name of Object.keys(declared ?? {})) names.add(name);
	}
	return [...names].sort();
}
