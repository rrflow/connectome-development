/*
 * An engine query value read as a plain value: what a JSON view, a table cell
 * or an export shows. Nothing here guesses a type the engine did not give.
 */
import type { RrdQueryRowView, RrdQueryValue } from "./query-views";

export type PlainValue =
	| null
	| boolean
	| number
	| string
	| PlainValue[]
	| { [key: string]: PlainValue };

/**
 * An integer becomes a number only when a double holds it exactly; a wider
 * one stays decimal text so no digit is lost. A decimal stays text: its digits
 * are the engine's, and a double would round them.
 */
export function plainValue(value: RrdQueryValue): PlainValue {
	switch (value.type) {
		case "null":
			return null;
		case "bool":
			return value.value;
		case "integer":
		case "unsigned": {
			const number = Number(value.value);
			return Number.isSafeInteger(number) ? number : value.value;
		}
		case "decimal":
		case "string":
		case "digest":
			return value.value;
		case "list":
			return value.value.map(plainValue);
		case "map":
			return Object.fromEntries(
				Object.entries(value.value).map(([key, item]) => [key, plainValue(item)]),
			);
	}
}

/** One row as a plain object: its identity first, then its values by name. */
export function plainRow(row: RrdQueryRowView): Record<string, PlainValue> {
	const values: Record<string, PlainValue> = { identity: row.identity };
	for (const [name, value] of Object.entries(row.typed)) values[name] = plainValue(value);
	return values;
}

/** A value as one line of text, the way a table cell shows it. */
export function valueText(value: RrdQueryValue): string {
	switch (value.type) {
		case "null":
			return "null";
		case "bool":
			return String(value.value);
		case "list":
		case "map":
			return JSON.stringify(plainValue(value));
		default:
			return value.value;
	}
}
