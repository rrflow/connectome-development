/*
 * The writes the Explorer and the inspector propose, as the contract's typed
 * mutations. A property takes the type the schema declares for it; without a
 * declaration, the type of the value the record holds now; without either,
 * the type its JSON reads as. The engine still validates every mutation when
 * the change is previewed, and nothing is written until it is committed.
 */
import {
	type DataLogicalModel,
	type DataReference,
	parseValue,
	type QueryValue,
	type QueryValueType,
	type TransactionMutation,
	ValueError,
	value,
} from "../model.ts";
import { toQueryValue } from "./query-parameters.ts";
import { type PlainValue, plainValue } from "./query-values.ts";
import type { RrdQueryRowView, RrdQueryValue } from "./query-views.ts";

/** Most mutations one change carries (`rrd/contract` MAX_TRANSACTION_CLAIMS). */
export const MAX_CHANGE_MUTATIONS = 4096;

/** The two families a person writes by hand: records and the relations between them. */
export type WriteFamily = "record" | "relation";

/** Fields the engine gives every row of a family. They are not properties and are never written as one. */
export const BUILT_IN_FIELDS: Record<WriteFamily, readonly string[]> = {
	record: ["id", "kind", "valid_from", "valid_to"],
	relation: ["id", "kind", "from_kind", "from_id", "to_kind", "to_id", "valid_from", "valid_to"],
};

/** Table models whose rows are records, written with `put_record`. */
const RECORD_MODELS = new Set([
	"document",
	"relational",
	"graph_node",
	"key_value",
	"reasoning_record",
	"lifecycle_record",
]);

/** The write a table of this model takes, or null when it is not written by hand here. */
export function writeFamily(model: string): WriteFamily | null {
	if (model === "graph_relation") return "relation";
	return RECORD_MODELS.has(model) ? "record" : null;
}

/** What the schema declares for one property. */
export interface DeclaredProperty {
	value_type: QueryValueType;
	required?: boolean;
}

/** Base-36 digits of the time in a generated id: enough until the year 5138. */
const TIME_DIGITS = 9;

/**
 * An id for a record written without one. The engine requires an id and
 * generates none; this one is the time in base 36, padded to a fixed width so
 * ids sort in creation order, then eight random base-36 characters.
 */
export function generateId(now = Date.now(), random = Math.random): string {
	let tail = "";
	for (let index = 0; index < 8; index++) tail += Math.floor(random() * 36).toString(36);
	return `${now.toString(36).padStart(TIME_DIGITS, "0")}-${tail}`;
}

function isObject(input: unknown): input is Record<string, unknown> {
	return typeof input === "object" && input !== null && !Array.isArray(input);
}

function describe(input: unknown): string {
	if (input === null) return "null";
	if (Array.isArray(input)) return "a list";
	if (typeof input === "object") return "a map";
	return `the ${typeof input} ${JSON.stringify(input)}`;
}

const NAMES: Record<QueryValueType, string> = {
	null: "null",
	bool: "true or false",
	integer: "a whole number",
	unsigned: "a whole number of zero or more",
	decimal: "a number",
	string: "text",
	digest: "a 64-character hexadecimal digest",
	list: "a list",
	map: "a map",
};

/** One JSON value as the contract's value of `type`, or a refusal naming the property. */
function convert(input: unknown, type: QueryValueType, name: string): QueryValue {
	try {
		switch (type) {
			case "null":
				if (input === null) return value.null();
				break;
			case "bool":
				if (typeof input === "boolean") return value.bool(input);
				break;
			case "integer":
			case "unsigned":
				if (typeof input === "number") {
					return type === "integer" ? value.integer(input) : value.unsigned(input);
				}
				// A number past 2^53 travels as its digits so none is lost.
				if (typeof input === "string") return parseValue(type, input);
				break;
			case "decimal":
				if (typeof input === "number") return value.decimal(String(input));
				if (typeof input === "string") return value.decimal(input);
				break;
			case "string":
				if (typeof input === "string") return value.string(input);
				break;
			case "digest":
				if (typeof input === "string") return value.digest(input);
				break;
			case "list":
				if (Array.isArray(input)) return toQueryValue(input);
				break;
			case "map":
				if (isObject(input)) return toQueryValue(input);
				break;
		}
	} catch (error) {
		throw new ValueError(`${name}: ${error instanceof Error ? error.message : String(error)}`);
	}
	throw new ValueError(`${name} must be ${NAMES[type]}; it is ${describe(input)}`);
}

/**
 * A JSON object of properties as the contract's typed values. `declared` is
 * the schema's rule for each property; `current` the values the record holds
 * now, whose types an edit keeps.
 */
export function typedProperties(
	input: Record<string, unknown>,
	declared: Record<string, DeclaredProperty> = {},
	current: Record<string, RrdQueryValue> = {},
): Record<string, QueryValue> {
	const typed: Record<string, QueryValue> = {};
	for (const [name, item] of Object.entries(input)) {
		const rule = declared[name];
		const held = current[name]?.type;
		if (rule) {
			typed[name] =
				item === null && !rule.required
					? value.null()
					: convert(item, rule.value_type, name);
		} else if (held && held !== "null" && item !== null) {
			typed[name] = convert(item, held, name);
		} else {
			typed[name] = toQueryValue(item);
		}
	}
	return typed;
}

/** A row's properties as plain JSON for editing: every field but the family's built-ins. */
export function editableProperties(
	row: RrdQueryRowView,
	family: WriteFamily,
): Record<string, PlainValue> {
	const skip = new Set(BUILT_IN_FIELDS[family]);
	return Object.fromEntries(
		Object.entries(row.typed)
			.filter(([name]) => !skip.has(name))
			.map(([name, item]) => [name, plainValue(item)]),
	);
}

/** Writes a record version that holds from `validFrom`. */
export function putRecord(
	target: DataReference,
	properties: Record<string, QueryValue>,
	validFrom: number,
): TransactionMutation {
	return { mutation: "put_record", reference: target, valid_from: validFrom, properties };
}

/** Writes a relation version from one record to another that holds from `validFrom`. */
export function putRelation(
	target: DataReference,
	from: DataReference,
	to: DataReference,
	properties: Record<string, QueryValue>,
	validFrom: number,
): TransactionMutation {
	return {
		mutation: "put_relation",
		reference: target,
		from,
		to,
		valid_from: validFrom,
		properties,
	};
}

/** Retires a record or relation from `at` on; its earlier versions stay in history. */
export function retire(model: string, target: DataReference, at: number): TransactionMutation {
	return {
		mutation: "retire_data",
		model: model as DataLogicalModel,
		target: { identity: "reference", reference: target },
		effective_at: at,
	};
}

/** A table's schema entry as `schema()` returns it: its model and its declarations by family. */
export interface TableDeclaration {
	name: string;
	model: string;
	properties: Record<string, unknown>;
	/** `strict` checks properties against the declarations; `schemaless` does not. */
	mode?: string;
	/** Whether a strict table takes properties it does not declare. */
	additional_properties?: boolean;
}

/**
 * The first reason the engine would refuse these contents for `table`, in the
 * engine's own words (rrflow/db semantic_commit/schema_check.rs), or null when
 * it would take them: a value that does not fit its declared type, a missing
 * required property, or an undeclared one on a strict table that takes none.
 */
export function contentsProblem(
	input: Record<string, unknown>,
	table: TableDeclaration | undefined,
	family: WriteFamily,
	current: Record<string, RrdQueryValue> = {},
): string | null {
	const declared = declaredProperties(table, family);
	try {
		typedProperties(input, declared, current);
	} catch (error) {
		if (error instanceof ValueError) return error.message;
		throw error;
	}
	if (!table || table.mode !== "strict") return null;
	const object = family === "relation" ? "relation" : "record";
	for (const [name, rule] of Object.entries(declared)) {
		if (rule.required && !(name in input)) {
			return `${object} type ${table.name} is missing required property "${name}"`;
		}
	}
	if (table.additional_properties === false) {
		const extra = Object.keys(input).find((name) => !(name in declared));
		if (extra !== undefined) {
			return `${object} type ${table.name} contains undeclared property "${extra}"`;
		}
	}
	return null;
}

function entries(input: unknown): Record<string, unknown> {
	return isObject(input) ? input : {};
}

/** The properties the schema declares for a table's records or relations, with their types. */
export function declaredProperties(
	table: TableDeclaration | undefined,
	family: WriteFamily,
): Record<string, DeclaredProperty> {
	const declared = entries(entries(table?.properties[family]).properties);
	const rules: Record<string, DeclaredProperty> = {};
	for (const [name, rule] of Object.entries(declared)) {
		const type = entries(rule).value_type;
		if (typeof type === "string") {
			rules[name] = {
				value_type: type as QueryValueType,
				required: entries(rule).required === true,
			};
		}
	}
	return rules;
}

/** The record kinds a relation table may start from and end at; empty means any. */
export function relationEnds(table: TableDeclaration | undefined): {
	from: string[];
	to: string[];
} {
	const rule = entries(table?.properties.relation);
	const kinds = (input: unknown) =>
		Array.isArray(input)
			? input.filter((kind): kind is string => typeof kind === "string")
			: [];
	return { from: kinds(rule.from), to: kinds(rule.to) };
}
