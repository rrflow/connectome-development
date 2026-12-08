/**
 * An rrflowQL schema program as RRD's `rrd_query_program` runs it: statements
 * between `BEGIN` and a disposition, committed or refused whole. The table
 * designer and the Explorer both send these.
 */

export type Disposition = "COMMIT" | "CANCEL";

export function dropStatement(name: string): string {
	return `DROP TABLE ${name}`;
}

/** A whole program: schema statements between `BEGIN` and the disposition. */
export function programText(statements: string[], disposition: Disposition): string {
	return `BEGIN; ${[...statements, disposition].join("; ")};`;
}
