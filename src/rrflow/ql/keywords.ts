/*
 * The words the engine's parser reads, for `classify`.
 *
 * Read from `rrflow/ql/src/syntax` at RRFlow main: `parser.rs`, `nearest.rs`,
 * `projection.rs`, `schema.rs`, `mutation/parse.rs` and `parse.rs`. This
 * module imports nothing.
 */

/**
 * The words the engine's query parser reads as keywords, in any case
 * (`rrflow/ql/src/syntax/parser.rs`, `nearest.rs`, `projection.rs`). Where a
 * word could also be a property name, the place it stands in decides: a word
 * in a field's place is a field.
 */
export const KEYWORDS = new Set([
	"SELECT",
	"FROM",
	"LEFT",
	"JOIN",
	"ON",
	"AT",
	"VALID",
	"KNOWN",
	"HEAD",
	"WHERE",
	"AND",
	"OR",
	"NOT",
	"IN",
	"NEAREST",
	"TO",
	"METRIC",
	"COSINE",
	"DOT",
	"EUCLIDEAN",
	"MANHATTAN",
	"FUSE",
	"RRF",
	"PROJECT",
	"AS",
	"COUNT",
	"SUM",
	"MIN",
	"MAX",
	"AVG",
	"GROUP",
	"HAVING",
	"ORDER",
	"BY",
	"ASC",
	"DESC",
	"NULLS",
	"FIRST",
	"LAST",
	"LIMIT",
	"OFFSET",
	"EXPLAIN",
	"CONTRACT",
	"ANALYZE",
	"START",
	"EACH",
	"STEP",
	"EDGE",
	"DIRECTION",
	"DEPTH",
	"OUTGOING",
	"INCOMING",
	"BOTH",
]);

/**
 * The words that open a statement of a transaction program
 * (`rrflow/ql/src/syntax/parse.rs` `parse_transaction_program`) or a query.
 */
export const STATEMENT_KEYWORDS = new Set([
	"BEGIN",
	"TABLE",
	"DROP",
	"PUT",
	"RETIRE",
	"MUTATE",
	"COMMIT",
	"CANCEL",
	"SELECT",
	"FROM",
]);

/** The words a TABLE or DROP TABLE statement reads (`rrflow/ql/src/syntax/schema.rs`). */
export const SCHEMA_KEYWORDS = new Set([
	"TABLE",
	"FROM",
	"TO",
	"REQUIRED",
	"UNIQUE",
	"PAIR",
	"MAX",
	"OUT",
	"IN",
	"OPEN",
]);

/**
 * The words a PUT or RETIRE statement reads outside its field list, in any
 * case (`rrflow/ql/src/syntax/mutation/parse.rs`).
 */
export const WRITE_KEYWORDS = new Set(["PUT", "RETIRE", "FROM", "TO", "AT", "VALID", "UNTIL"]);
/** What a PUT or RETIRE statement writes: the word after the verb, in any case. */
export const WRITE_FAMILIES = new Set(["record", "relation"]);

/** The source families a query reads from as `family:name`, in any case. */
export const FAMILIES = new Set([
	"record",
	"relation",
	"event",
	"series",
	"geo",
	"vector",
	"traverse",
	"claim",
]);
// A pattern names no type: `FROM pattern START …`.
export const BARE_FAMILIES = new Set(["pattern", "claim"]);

// Totals a projection reads when a `(` follows them.
export const AGGREGATES = new Set(["COUNT", "SUM", "MIN", "MAX", "AVG"]);
export const METRICS = new Set(["COSINE", "DOT", "EUCLIDEAN", "MANHATTAN"]);

// Keywords that open a clause of the parser's grammar.
export const CLAUSES = new Set([
	"SELECT",
	"FROM",
	"JOIN",
	"ON",
	"AT",
	"WHERE",
	"NEAREST",
	"PROJECT",
	"GROUP",
	"HAVING",
	"ORDER",
	"LIMIT",
	"OFFSET",
	"EXPLAIN",
	"START",
	"STEP",
	"DIRECTION",
	"DEPTH",
]);
/**
 * The functions the language defines (`ScalarFunction` in
 * `rrflow/ql/src/plan/expression.rs`), read as a call when a `(` follows.
 */
export const FUNCTIONS = [
	"lower",
	"upper",
	"trim",
	"length",
	"concat",
	"substring",
	"replace",
	"starts_with",
	"ends_with",
	"contains",
	"abs",
	"coalesce",
] as const;
/** The clauses whose words are values: fields, calls and operators. */
export const EXPRESSION_CLAUSES = new Set(["WHERE", "HAVING", "PROJECT", "SELECT"]);
/** `+`, `-`, `/` and `%` standing alone; `*` is its own token. */
export const ARITHMETIC = new Set(["+", "-", "/", "%"]);
// Words that join or negate conditions inside WHERE and HAVING.
export const CONDITION_WORDS = new Set(["AND", "OR", "NOT", "IN"]);
export const VALUE_WORDS = ["TRUE", "FALSE", "NULL"];
