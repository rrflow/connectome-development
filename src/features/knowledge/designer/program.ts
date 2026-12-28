import { isCanonicalId } from "../../../rrflow/model.ts";
import type { SchemaTable, TableShapes } from "../models/schema-graph.ts";

/**
 * The table designer's rrflowQL: `TABLE` and `DROP TABLE` statements in a
 * transaction program, spelled exactly as the engine spells them back
 * (`rrflow/ql/src/syntax/schema.rs`, `TableDefinition::canonical`). Pure, so
 * `scripts/test-table-designer.mjs` checks it without a window.
 *
 * A `TABLE` statement replaces one table's whole definition. The designer
 * therefore starts an edit from everything the engine holds for that table,
 * and refuses to edit a table holding a setting the statement cannot say,
 * because saving would drop that setting.
 */

/** The property types a `TABLE` statement accepts. */
export const FIELD_TYPES = [
	"null",
	"bool",
	"integer",
	"unsigned",
	"decimal",
	"string",
	"digest",
	"list",
	"map",
] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

/** The record-like models a `TABLE` statement accepts, beside `graph_relation`. */
export const RECORD_MODELS = [
	"document",
	"relational",
	"graph_node",
	"key_value",
	"reasoning_record",
	"lifecycle_record",
] as const;
export const RELATION_MODEL = "graph_relation";
/** Tables that are only added to: what happened, when. */
export const EVENT_MODELS = ["event", "reasoning_event", "lifecycle_event"] as const;
export const TABLE_MODELS = [...RECORD_MODELS, RELATION_MODEL, ...EVENT_MODELS] as const;
export type TableModel = (typeof TABLE_MODELS)[number];

/** Engine-owned tables carry this prefix; the designer leaves them alone. */
export const ENGINE_OWNED_PREFIX = "rrflow-";
const FIELD_NAME = /^[A-Za-z0-9_.]+$/;

export interface FieldDraft {
	name: string;
	type: FieldType;
	required: boolean;
	/** Records only; a relation limits pairs with `uniquePair`. */
	unique: boolean;
}

export interface TableDraft {
	name: string;
	model: TableModel;
	fields: FieldDraft[];
	/** Accept fields the table does not declare (`OPEN`). */
	open: boolean;
	/** Relations only: the kinds an edge may start at and end at. */
	from: string[];
	to: string[];
	uniquePair: boolean;
	maxOut: number | null;
	maxIn: number | null;
}

export function emptyDraft(): TableDraft {
	return {
		name: "",
		model: "document",
		fields: [],
		open: false,
		from: [],
		to: [],
		uniquePair: false,
		maxOut: null,
		maxIn: null,
	};
}

/**
 * Whether the editor holds something the engine does not: a table's draft
 * against the table as read, a new table's against an empty draft. Two drafts
 * that state the same `TABLE` statement are the same table.
 */
export function draftChanged(original: TableDraft | null, draft: TableDraft): boolean {
	return tableStatement(draft) !== tableStatement(original ?? emptyDraft());
}

export function isRelation(draft: Pick<TableDraft, "model">): boolean {
	return draft.model === RELATION_MODEL;
}

/** Whether its fields can be unique: those of a record can. */
export const takesUnique = ({ model }: Pick<TableDraft, "model">): boolean =>
	(RECORD_MODELS as readonly string[]).includes(model);

function kinds(names: string[]): string {
	return [...new Set(names)].sort().join("|");
}

/** The `TABLE` statement for `draft`, in the engine's canonical spelling. */
export function tableStatement(draft: TableDraft): string {
	const relation = isRelation(draft);
	let text = `TABLE ${draft.name} ${draft.model}`;
	if (relation) text += ` FROM ${kinds(draft.from)} TO ${kinds(draft.to)}`;
	if (draft.fields.length > 0) {
		const fields = draft.fields.map((field) => {
			let item = `${field.name} ${field.type}`;
			if (field.required) item += " REQUIRED";
			if (field.unique && takesUnique(draft)) item += " UNIQUE";
			return item;
		});
		text += ` (${fields.join(", ")})`;
	}
	if (relation) {
		if (draft.uniquePair) text += " UNIQUE PAIR";
		if (draft.maxOut !== null) text += ` MAX OUT ${draft.maxOut}`;
		if (draft.maxIn !== null) text += ` MAX IN ${draft.maxIn}`;
	}
	if (draft.open) text += " OPEN";
	return text;
}

function article(word: string): string {
	return /^[aeiou]/.test(word) ? "an" : "a";
}

/** What stops `draft` from being sent, in words for the operator. */
export function draftProblems(draft: TableDraft, otherTables: string[] = []): string[] {
	const problems: string[] = [];
	const relation = isRelation(draft);
	if (!isCanonicalId(draft.name)) {
		problems.push(
			"The table name must be a canonical id: lowercase letters, digits, '.', '-' or '_'.",
		);
	} else if (draft.name.startsWith(ENGINE_OWNED_PREFIX)) {
		problems.push(`Names starting with "${ENGINE_OWNED_PREFIX}" belong to the engine.`);
	}
	if (!(TABLE_MODELS as readonly string[]).includes(draft.model)) {
		problems.push(`"${draft.model}" is not a model a TABLE statement accepts.`);
	}
	const seen = new Set<string>();
	draft.fields.forEach((field, index) => {
		const label = field.name || `Field ${index + 1}`;
		if (!FIELD_NAME.test(field.name)) {
			problems.push(`${label}: a field name holds letters, digits, '_' or '.'.`);
		}
		if (seen.has(field.name)) problems.push(`${label} is declared twice.`);
		seen.add(field.name);
		if (!(FIELD_TYPES as readonly string[]).includes(field.type)) {
			problems.push(`${label}: "${field.type}" is not a field type the engine has.`);
		}
		if (relation && field.unique) {
			problems.push(`${label}: a relation field cannot be unique; use "unique pair".`);
		} else if (field.unique && !takesUnique(draft)) {
			problems.push(`${label}: an event's field cannot be unique.`);
		}
	});
	if (relation) {
		for (const [end, names] of [
			["from", draft.from],
			["to", draft.to],
		] as const) {
			if (names.length === 0) problems.push(`A relation names at least one "${end}" table.`);
			for (const name of names) {
				if (!isCanonicalId(name)) problems.push(`"${name}" is not a table name.`);
				else if (!otherTables.includes(name) && name !== draft.name) {
					problems.push(`The "${end}" table "${name}" does not exist.`);
				}
			}
		}
		for (const [label, limit] of [
			["Max out", draft.maxOut],
			["Max in", draft.maxIn],
		] as const) {
			if (limit !== null && (!Number.isSafeInteger(limit) || limit < 1)) {
				problems.push(`${label} must be a whole number of at least 1.`);
			}
		}
	}
	return problems;
}

/**
 * The draft that restates `table` exactly, or the settings a `TABLE`
 * statement cannot say, which saving would drop.
 */
export function draftFromTable(
	table: SchemaTable,
): { draft: TableDraft; unsupported: [] } | { draft: null; unsupported: string[] } {
	const shapes = (table.properties ?? {}) as TableShapes;
	const unsupported: string[] = [];
	if (table.name.startsWith(ENGINE_OWNED_PREFIX)) unsupported.push("it belongs to the engine");
	if (table.mode !== "strict") unsupported.push(`its mode is ${table.mode}`);
	if (Object.keys(shapes.table ?? {}).length > 0 || table.additional_properties) {
		unsupported.push("it has table-level properties");
	}
	const relation = table.model === RELATION_MODEL;
	const event = (EVENT_MODELS as readonly string[]).includes(table.model);
	if (!(TABLE_MODELS as readonly string[]).includes(table.model)) {
		unsupported.push(`model ${table.model} cannot be designed here`);
	}
	const family = relation ? "relation" : event ? "event" : "record";
	const shape = shapes[family];
	if (!shape) unsupported.push(`it has no ${family} definition`);
	if (shapes.event?.subject_required || shapes.event?.subject_types?.length) {
		unsupported.push("it says what its events are about");
	}
	if (relation && (shapes.relation?.on_delete_from || shapes.relation?.on_delete_to)) {
		unsupported.push("it has a delete rule for its ends");
	}
	if (unsupported.length > 0 || !shape) return { draft: null, unsupported };
	for (const [name, property] of Object.entries(shape.properties ?? {})) {
		if (!(FIELD_TYPES as readonly string[]).includes(property.value_type)) {
			unsupported.push(`field ${name} has type ${property.value_type}`);
		}
		if (property.checks?.length) unsupported.push(`field ${name} checks its values`);
	}
	if (unsupported.length > 0) return { draft: null, unsupported };
	const unique = new Set(shapes.record?.unique_properties ?? []);
	return {
		draft: {
			name: table.name,
			model: table.model as TableModel,
			fields: Object.entries(shape.properties ?? {})
				.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
				.map(([name, property]) => ({
					name,
					type: property.value_type as FieldType,
					required: Boolean(property.required),
					unique: unique.has(name),
				})),
			open: Boolean(shape.allow_additional_properties),
			from: [...(shapes.relation?.from ?? [])],
			to: [...(shapes.relation?.to ?? [])],
			uniquePair: Boolean(shapes.relation?.unique_pair),
			maxOut: shapes.relation?.max_outgoing ?? null,
			maxIn: shapes.relation?.max_incoming ?? null,
		},
		unsupported: [],
	};
}

/**
 * The changes from `before` to `after` the engine checks against live rows
 * at commit: a field it now requires, a changed type, a new unique field, a
 * field removed from a table that no longer accepts undeclared fields.
 */
export function liveRowChecks(before: TableDraft | null, after: TableDraft): string[] {
	if (!before) return [];
	const checks: string[] = [];
	const old = new Map(before.fields.map((field) => [field.name, field]));
	for (const field of after.fields) {
		const was = old.get(field.name);
		if (!was) {
			if (field.required)
				checks.push(`every row needs a value for the new field ${field.name}`);
			continue;
		}
		if (was.type !== field.type) {
			checks.push(`every ${field.name} must already be ${article(field.type)} ${field.type}`);
		}
		if (field.required && !was.required)
			checks.push(`every row needs a value for ${field.name}`);
		if (field.unique && !was.unique) checks.push(`no two rows may share a ${field.name}`);
	}
	const kept = new Set(after.fields.map((field) => field.name));
	const removed = before.fields.filter((field) => !kept.has(field.name));
	if (removed.length > 0 && !after.open) {
		checks.push(`no row may hold ${removed.map((field) => field.name).join(", ")}`);
	}
	if (before.open && !after.open) checks.push("no row may hold an undeclared field");
	return checks;
}
