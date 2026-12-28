import type { RrdSchemaView } from "../../../rrflow/session.ts";

/**
 * The schema diagram, read from RRD's `data-schema-read` (the `rrd_schema`
 * command). Pure functions, so `scripts/test-schema-graph.mjs` checks them
 * without a window.
 *
 * Every table is a node. A relation table is a node too, linked from each kind
 * it may start at and to each kind it may end at, so a relation's constraints
 * stay on one node. An event table is linked to each kind it may be about.
 * RRFlow has no field-typed links: every link is a relation with declared ends.
 */

/** One property as the engine declares it (`DataPropertySchema`). */
export interface SchemaProperty {
	value_type: string;
	required: boolean;
	/** What every value of it must pass (`ASSERT`). */
	checks?: unknown[];
}

interface Shaped {
	properties?: Record<string, SchemaProperty>;
	allow_additional_properties?: boolean;
}

/** `DataRecordSchema`. */
export interface RecordShape extends Shaped {
	unique_properties?: string[];
}

/** `DataRelationSchema`. */
export interface RelationShape extends Shaped {
	from?: string[];
	to?: string[];
	unique_pair?: boolean;
	max_outgoing?: number;
	max_incoming?: number;
	on_delete_from?: string;
	on_delete_to?: string;
}

/** `DataEventSchema`. */
export interface EventShape extends Shaped {
	subject_required?: boolean;
	subject_types?: string[];
}

/** How `rrd_schema` groups one table's definitions (`src-tauri/src/rrd.rs`). */
export interface TableShapes {
	table?: Record<string, SchemaProperty>;
	record?: RecordShape | null;
	relation?: RelationShape | null;
	event?: EventShape | null;
}

export type SchemaTable = RrdSchemaView["tables"][number];

export interface SchemaNode {
	id: string;
	label: string;
	model: string;
	mode: string;
}

export interface SchemaEdge {
	id: string;
	from: string;
	to: string;
	/** `from` and `to` of a relation, `subject` of an event. */
	role: "from" | "to" | "subject";
}

export interface SchemaWarning {
	table: string;
	message: string;
}

export interface SchemaGraph {
	nodes: SchemaNode[];
	edges: SchemaEdge[];
	/** A node standing for a kind a relation or event names but no table declares. */
	missing: string[];
	warnings: SchemaWarning[];
}

/** Each property of a table, from whichever definition holds it, sorted by name. */
export interface PropertyRow {
	name: string;
	value_type: string;
	required: boolean;
	unique: boolean;
	/** `table`, `record`, `relation` or `event`. */
	source: string;
}

export function shapesOf(table: SchemaTable): TableShapes {
	return (table.properties ?? {}) as TableShapes;
}

export function propertyRows(table: SchemaTable): PropertyRow[] {
	const shapes = shapesOf(table);
	const unique = new Set(shapes.record?.unique_properties ?? []);
	const rows: PropertyRow[] = [];
	const add = (source: string, properties: Record<string, SchemaProperty> | undefined) => {
		for (const [name, property] of Object.entries(properties ?? {})) {
			rows.push({
				name,
				value_type: property.value_type,
				required: Boolean(property.required),
				unique: unique.has(name),
				source,
			});
		}
	};
	add("table", shapes.table);
	add("record", shapes.record?.properties);
	add("relation", shapes.relation?.properties);
	add("event", shapes.event?.properties);
	return rows.sort((a, b) => a.name.localeCompare(b.name) || a.source.localeCompare(b.source));
}

export function schemaGraph(tables: SchemaTable[]): SchemaGraph {
	const declared = new Set(tables.map((table) => table.name));
	const nodes: SchemaNode[] = tables.map((table) => ({
		id: table.name,
		label: table.name,
		model: table.model,
		mode: table.mode,
	}));
	const edges: SchemaEdge[] = [];
	const missing = new Set<string>();
	const warnings: SchemaWarning[] = [];
	const link = (from: string, to: string, role: SchemaEdge["role"]) => {
		for (const end of [from, to]) {
			if (!declared.has(end)) missing.add(end);
		}
		edges.push({ id: `${role}:${from}->${to}`, from, to, role });
	};
	for (const table of tables) {
		const shapes = shapesOf(table);
		const relation = shapes.relation;
		if (table.model === "graph_relation") {
			if (!relation) {
				warnings.push({
					table: table.name,
					message: "No relation definition is installed.",
				});
				continue;
			}
			const from = relation.from ?? [];
			const to = relation.to ?? [];
			if (from.length === 0) {
				warnings.push({
					table: table.name,
					message: "Declares no kind a relation may start at.",
				});
			}
			if (to.length === 0) {
				warnings.push({
					table: table.name,
					message: "Declares no kind a relation may end at.",
				});
			}
			for (const kind of from) link(kind, table.name, "from");
			for (const kind of to) link(table.name, kind, "to");
			for (const kind of [...from, ...to]) {
				if (!declared.has(kind)) {
					warnings.push({
						table: table.name,
						message: `Names kind "${kind}", which no table declares.`,
					});
				}
			}
		}
		for (const kind of shapes.event?.subject_types ?? []) {
			link(table.name, kind, "subject");
			if (!declared.has(kind)) {
				warnings.push({
					table: table.name,
					message: `Is about kind "${kind}", which no table declares.`,
				});
			}
		}
	}
	const unique = [...new Map(edges.map((edge) => [edge.id, edge])).values()];
	return {
		nodes: [
			...nodes,
			...[...missing].sort().map((kind) => ({
				id: kind,
				label: kind,
				model: "undeclared",
				mode: "",
			})),
		],
		edges: unique,
		missing: [...missing].sort(),
		warnings,
	};
}

/**
 * The table's whole definition as one JSON document, in the shape the engine
 * reads: the table schema, then whichever specialised schema it has.
 */
export function tableDefinition(table: SchemaTable): Record<string, unknown> {
	const shapes = shapesOf(table);
	const definition: Record<string, unknown> = {
		tables: {
			[table.name]: {
				model: table.model,
				mode: table.mode,
				properties: shapes.table ?? {},
				allow_additional_properties: table.additional_properties,
			},
		},
	};
	if (shapes.record) definition.records = { [table.name]: shapes.record };
	if (shapes.relation) definition.relations = { [table.name]: shapes.relation };
	if (shapes.event) definition.events = { [table.name]: shapes.event };
	// The registry's organisation keys, so the definition carries the table's domain and tags.
	definition.organisation = {
		kind_domains: { [table.name]: table.domain },
		kind_tags: { [table.name]: table.tags },
	};
	return definition;
}

/** Nodes reached from `start` by following edges both ways, `depth` steps out. */
export function neighbourhood(graph: SchemaGraph, start: string, depth: number): Set<string> {
	const seen = new Set([start]);
	let frontier = [start];
	for (let step = 0; step < depth && frontier.length > 0; step++) {
		const next: string[] = [];
		for (const edge of graph.edges) {
			for (const [a, b] of [
				[edge.from, edge.to],
				[edge.to, edge.from],
			]) {
				if (frontier.includes(a) && !seen.has(b)) {
					seen.add(b);
					next.push(b);
				}
			}
		}
		frontier = next;
	}
	return seen;
}

function counted(count: number, one: string, many: string): string {
	return `${count} ${count === 1 ? one : many}`;
}

/**
 * The text a schema diagram draws on a table's node. `name` draws the name;
 * `summary` adds how many properties the table declares and how many query
 * indexes the engine holds over it; `fields` draws the name and leaves the
 * properties to `nodeCard`. A kind no table declares has nothing to
 * count, so it shows its name either way.
 */
export function nodeLabel(
	name: string,
	table: SchemaTable | undefined,
	content: "name" | "summary" | "fields",
	indexes: number,
): string {
	if (content !== "summary" || !table) return name;
	const properties = propertyRows(table).length;
	return `${name} (${counted(properties, "property", "properties")}, ${counted(indexes, "index", "indexes")})`;
}

/** Most property lines a table's card draws; the rest are counted on one line. */
export const CARD_PROPERTIES = 12;

/**
 * The card a schema diagram draws beside a table when it shows fields: a
 * relation's ends, then each property with its value type, marked when
 * required. A strict table has a solid border and any other mode a dashed one.
 * A kind no table declares has no card.
 */
export function nodeCard(
	table: SchemaTable | undefined,
): { lines: string[]; dashed: boolean } | undefined {
	if (!table) return undefined;
	const lines: string[] = [];
	const relation = shapesOf(table).relation;
	if (relation) {
		lines.push(`from ${(relation.from ?? []).join(", ") || "any"}`);
		lines.push(`to ${(relation.to ?? []).join(", ") || "any"}`);
	}
	const rows = propertyRows(table);
	if (rows.length === 0) lines.push("No properties declared.");
	for (const row of rows.slice(0, CARD_PROPERTIES)) {
		lines.push(`${row.name}: ${row.value_type || "none"}${row.required ? ", required" : ""}`);
	}
	if (rows.length > CARD_PROPERTIES) {
		lines.push(
			`and ${counted(rows.length - CARD_PROPERTIES, "more property", "more properties")}`,
		);
	}
	return { lines, dashed: table.mode !== "strict" };
}
