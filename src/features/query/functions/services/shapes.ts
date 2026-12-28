/**
 * A function's typed shape as something to choose, not to write: the engine
 * contract's own kinds (`FunctionValueShape`), in a person's words.
 */
import type { FunctionShape } from "../../../../rrflow/functions/catalogue.ts";

export const SHAPES: readonly { value: string; label: string }[] = [
	{ value: "canonical_value_v1", label: "Anything" },
	{ value: "string", label: "Text" },
	{ value: "integer", label: "Whole number" },
	{ value: "unsigned", label: "Whole number, zero or more" },
	{ value: "decimal", label: "Decimal number" },
	{ value: "boolean", label: "True or false" },
	{ value: "list", label: "List" },
	{ value: "object", label: "Object with named values" },
	{ value: "digest", label: "Digest" },
	{ value: "null", label: "Nothing" },
];

/** What a new text or list may hold until a person says otherwise. */
const TEXT_BYTES = 1_024;
const LIST_ITEMS = 100;

/** An empty shape of one kind, with everything that kind must state. */
export function newShape(kind: string): FunctionShape {
	switch (kind) {
		case "string":
			return { shape: kind, max_bytes: TEXT_BYTES };
		case "list":
			return { shape: kind, items: newShape("canonical_value_v1"), max_items: LIST_ITEMS };
		case "object":
			return {
				shape: kind,
				properties: {},
				required: [],
				allow_additional_properties: false,
			};
		default:
			return { shape: kind };
	}
}

export interface ShapeProperty {
	name: string;
	shape: FunctionShape;
	required: boolean;
}

/** An object's named values. */
export function propertiesOf(shape: FunctionShape): ShapeProperty[] {
	const required = new Set((shape.required as string[] | undefined) ?? []);
	return Object.entries((shape.properties as Record<string, FunctionShape>) ?? {}).map(
		([name, value]) => ({ name, shape: value, required: required.has(name) }),
	);
}

/** The object with these named values in place of its own. */
export const withProperties = (
	shape: FunctionShape,
	properties: readonly ShapeProperty[],
): FunctionShape => ({
	...shape,
	properties: Object.fromEntries(properties.map(({ name, shape: value }) => [name, value])),
	required: properties.filter(({ required }) => required).map(({ name }) => name),
});

/** Why a value cannot have this name among `others`, or nothing. */
export function propertyNameProblem(name: string, others: readonly string[]): string | undefined {
	if (!name.trim()) return "Name it";
	return others.includes(name) ? "Another value has this name" : undefined;
}
