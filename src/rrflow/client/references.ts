/*
 * A record a result names, and the read that fetches it. A row's identity is
 * `record:<kind>:<id>` or `relation:<kind>:<id>`; a traversal path step and a
 * record address are `<kind>:<id>`. The engine escapes `%` and `:` inside each
 * part (`rrflow/core/src/result_identity.rs`), so they are unescaped here.
 */

export interface RecordReference {
	family: "record" | "relation";
	kind: string;
	id: string;
}

/** A kind the query language can spell without quoting. */
const PLAIN_NAME = /^[A-Za-z_][A-Za-z0-9_-]*$/;

function unescapePart(part: string): string | null {
	if (part.includes(":")) return null;
	let out = "";
	for (let index = 0; index < part.length; index++) {
		if (part[index] !== "%") {
			out += part[index];
			continue;
		}
		const code = part.slice(index + 1, index + 3);
		if (code === "25") out += "%";
		else if (code === "3A") out += ":";
		else return null;
		index += 2;
	}
	return out;
}

/** The record or relation `text` names, or null when it names neither. */
export function parseReference(text: string): RecordReference | null {
	const parts = text.split(":");
	let family: RecordReference["family"] = "record";
	if (parts.length === 3 && (parts[0] === "record" || parts[0] === "relation")) {
		family = parts[0];
		parts.shift();
	}
	if (parts.length !== 2) return null;
	const [kind, id] = parts.map(unescapePart);
	if (!kind || !id || !PLAIN_NAME.test(kind) || /\s|\//.test(id)) return null;
	return { family, kind, id };
}

/** The record at either end of a relation or traversal row, when the row has that end. */
export function endOf(
	values: Record<string, string>,
	end: "from" | "to" | "node",
): RecordReference | null {
	const kind = values[`${end}_kind`];
	const id = values[`${end}_id`];
	return kind && id && PLAIN_NAME.test(kind) ? { family: "record", kind, id } : null;
}

export const referenceKey = (reference: RecordReference) => `${reference.kind}:${reference.id}`;

/** The read that returns this one record as the engine holds it now. */
export function referenceQuery(reference: RecordReference, now = Date.now()): string {
	return `FROM ${reference.family}:${reference.kind} AT VALID ${now} KNOWN HEAD WHERE id = ${JSON.stringify(reference.id)} PROJECT *`;
}

/**
 * The relations of one kind that leave a record (`end` "from") or reach it
 * (`end` "to"), as the engine holds them now, at most `limit` of them.
 */
export function endpointQuery(
	relation: string,
	end: "from" | "to",
	record: RecordReference,
	limit: number,
	now = Date.now(),
): string {
	return `FROM relation:${relation} AT VALID ${now} KNOWN HEAD WHERE ${end}_kind = ${JSON.stringify(record.kind)} AND ${end}_id = ${JSON.stringify(record.id)} PROJECT * LIMIT ${limit}`;
}
