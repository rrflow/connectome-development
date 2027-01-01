#!/usr/bin/env node
/**
 * Checks Connectome's rrflowQL language (`src/rrflow/ql`) against
 * what the pinned engine said about RRFlow's own query vectors and a corpus
 * of queries (`src/rrflow/fixtures/engine-queries.json`, written and verified
 * by the RRD process test `rrd::client::process::language`).
 *
 *   node --experimental-strip-types scripts/check-rrflowql.mjs
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// Each part of the language model is its own file; there is no file that gathers them.
const part = (name) =>
	import(`file://${join(root, `src/rrflow/ql/${name}.ts`).replaceAll("\\", "/")}`);
const language = Object.assign(
	{},
	...(await Promise.all(
		["scan", "classify", "format", "record-id", "refusal", "keywords", "script"].map(part),
	)),
);
const golden = JSON.parse(
	readFileSync(join(root, "src/rrflow/fixtures/engine-queries.json"), "utf8"),
);
const lock = readFileSync(join(root, "src-tauri/Cargo.lock"), "utf8");
const pinned = lock.match(/rrflow-development\?rev=([0-9a-f]{40})/)?.[1];
assert.equal(golden.engine, pinned, "the golden queries come from the pinned engine");

const { scan, classify, layout, recordIds, refusalRange, LEXICAL_REASONS } = language;
const lexical = new Set(LEXICAL_REASONS);

let checks = 0;
const check = (name, test) => {
	try {
		test();
		checks++;
	} catch (error) {
		console.error(`rrflowQL: ${name}`);
		throw error;
	}
};
const words = (source, role) =>
	classify(source)
		.tokens.filter((token) => token.role === role)
		.map((token) => source.slice(token.from, token.to));
const roles = (source) =>
	classify(source)
		.tokens.map((token) => token.role)
		.join(" ");
// The parser quotes a word with Rust's `{:?}`.
const unquote = (text) =>
	text.replace(/\\(u\{([0-9a-f]+)\}|.)/g, (_, escaped, hex) =>
		hex
			? String.fromCodePoint(Number.parseInt(hex, 16))
			: ({ n: "\n", r: "\r", t: "\t", 0: "\0" }[escaped] ?? escaped),
	);

// The engine tokenizes a whole query before it parses any of it, so a query
// it refused for any other reason, or accepted, passed its tokenizer.
const refusedFor = new Set();
for (const entry of golden.queries) {
	check(`${entry.name} tokenizes as the engine's tokenizer does`, () => {
		const { refusal } = scan(entry.query);
		if (entry.outcome === "refused" && lexical.has(entry.reason)) {
			refusedFor.add(entry.reason);
			assert.deepEqual(refusal, { offset: entry.offset, reason: entry.reason });
		} else {
			assert.equal(refusal, null);
		}
	});
	if (entry.outcome === "accepted") {
		check(`${entry.name} reads like its canonical form`, () => {
			assert.equal(roles(entry.query), roles(entry.canonical));
		});
	}
	if (entry.outcome === "refused") {
		check(`${entry.name}'s refusal is placed where the engine put it`, () => {
			const { from, to } = refusalRange(entry.query, entry.offset);
			assert.ok(0 <= from && from <= entry.offset && entry.offset <= to, `${from}..${to}`);
			assert.ok(to <= entry.query.length && (from < to || entry.query.length === 0));
		});
		// A parse refusal that quotes a word quotes the token it stopped at.
		const quoted = entry.reason.match(/(?<!string )"((?:[^"\\]|\\.)*)"$/)?.[1];
		if (quoted !== undefined) {
			check(`${entry.name} stops at the token the engine names`, () => {
				const token = scan(entry.query).tokens.find((token) => token.from === entry.offset);
				assert.ok(token, `a token starts at ${entry.offset}`);
				assert.equal(entry.query.slice(token.from, token.to), unquote(quoted));
			});
		}
	}
}
check("the golden holds every refusal the engine's tokenizer makes", () => {
	assert.deepEqual([...refusedFor].sort(), [...lexical].sort());
});

const NL = String.fromCharCode(10);
// A WHERE condition's leaves: the comparisons and IN lists under OR, AND and NOT.
const leaves = (condition) =>
	condition.condition === "compare"
		? [{ field: condition.field, values: [condition.value] }]
		: condition.condition === "in"
			? [{ field: condition.field, values: condition.values }]
			: condition.condition === "not"
				? leaves(condition.member)
				: condition.members.flatMap(leaves);

// RRFlow's own vectors: each word is read in the place the engine's parse of
// it puts it.
for (const vector of golden.vectors) {
	const { source: query, canonical, ast } = vector;
	check(`vector ${query} reads as the engine parsed it`, () => {
		assert.equal(scan(query).refusal, null);
		assert.equal(roles(query), roles(canonical));
		const source = ast.source;
		assert.deepEqual(
			words(query, "family").map((word) => word.toLowerCase()),
			[source.family, ...(ast.join ? [ast.join.source.family] : [])],
		);
		const kind = (of) => of.kind ?? of.relation ?? of.predicate;
		assert.deepEqual(
			words(query, "kind"),
			[source, ...(ast.join ? [ast.join.source] : [])].map(kind).filter(Boolean),
		);
		assert.deepEqual(
			words(query, "reference"),
			source.start ? [source.start.kind, source.start.id] : [],
		);
		const conditions = (ast.conditions ?? []).flatMap(leaves);
		const fields = [
			...(ast.join ? [ast.join.left_field, ast.join.right_field] : []),
			...ast.filters.map((filter) => filter.field),
			...conditions.map((leaf) => leaf.field),
			...(ast.projection.kind === "fields" ? ast.projection.fields : []),
			...(ast.order ?? []).map((key) => key.field),
		];
		assert.deepEqual(words(query, "field").sort(), fields.sort());
		const parameters = [
			ast.temporal.valid_at,
			ast.temporal.known_at,
			...ast.filters.map((f) => f.value),
			...conditions.flatMap((leaf) => leaf.values),
		]
			.filter((expression) => expression.kind === "parameter")
			.map((expression) => `$${expression.value}`);
		assert.deepEqual(words(query, "parameter").sort(), parameters.sort());
	});
}

check("traversals, joins and values are read in place", () => {
	const traversal =
		'FROM traverse:depends_on START document:a DIRECTION BOTH DEPTH 3 AT VALID $t KNOWN HEAD WHERE done = true AND note != null AND title MATCH "a" PROJECT id, from';
	assert.deepEqual(words(traversal, "family"), ["traverse"]);
	assert.deepEqual(words(traversal, "kind"), ["depends_on"]);
	assert.deepEqual(words(traversal, "reference"), ["document", "a"]);
	assert.deepEqual(words(traversal, "field"), ["done", "note", "title", "id", "from"]);
	assert.deepEqual(words(traversal, "bool"), ["true"]);
	assert.deepEqual(words(traversal, "null"), ["null"]);
	assert.deepEqual(words(traversal, "operator"), ["=", "!=", "MATCH"]);
	const join = "FROM record:a JOIN record:b ON left = right AT VALID 1 KNOWN 2 PROJECT *";
	assert.deepEqual(words(join, "field"), ["left", "right"]);
	assert.deepEqual(words(join, "kind"), ["a", "b"]);
	assert.deepEqual(words(join, "number"), ["1", "2"]);
});
check("conditions, ordering, paging and counting are read in place", () => {
	const query =
		'FROM record:a AT VALID 1 KNOWN HEAD WHERE x = 1 AND (y > 2 OR NOT z IN ("a", null, $p)) AND NOT w = true PROJECT COUNT(*)';
	assert.deepEqual(words(query, "field"), ["x", "y", "z", "w"]);
	assert.deepEqual(words(query, "null"), ["null"]);
	assert.deepEqual(words(query, "bool"), ["true"]);
	assert.deepEqual(words(query, "parameter"), ["$p"]);
	assert.deepEqual(words(query, "keyword"), [
		...["FROM", "AT", "VALID", "KNOWN", "HEAD", "WHERE"],
		...["AND", "OR", "NOT", "IN", "AND", "NOT", "PROJECT", "COUNT"],
	]);
	const ordered =
		"FROM record:a AT VALID 1 KNOWN HEAD PROJECT id, count ORDER BY id DESC NULLS LAST, n ASC LIMIT 5 OFFSET 10";
	assert.deepEqual(words(ordered, "field"), ["id", "count", "id", "n"]);
	assert.deepEqual(words(ordered, "number"), ["1", "5", "10"]);
	// A leading minus makes a whole number negative; a minus alone, or one
	// before a word, is still a word.
	const signed =
		"FROM record:a AT VALID 1 KNOWN HEAD WHERE n > -5 AND m = -0 AND k != - AND j = -x PROJECT id";
	assert.deepEqual(words(signed, "number"), ["1", "-5", "-0"]);
	assert.equal(scan(signed).refusal, null);
	assert.deepEqual(words(ordered, "keyword"), [
		...["FROM", "AT", "VALID", "KNOWN", "HEAD", "PROJECT"],
		...["ORDER", "BY", "DESC", "NULLS", "LAST", "ASC", "LIMIT", "OFFSET"],
	]);
	assert.equal(
		layout(ordered),
		[
			"FROM record:a",
			"AT VALID 1 KNOWN HEAD",
			"PROJECT id, count",
			"ORDER BY id DESC NULLS LAST, n ASC",
			"LIMIT 5",
			"OFFSET 10",
		].join(NL),
	);
});
check("computed values, calls, HAVING, LEFT JOIN and subqueries are read in place", () => {
	const computed =
		'FROM record:a AT VALID 1 KNOWN HEAD WHERE qty * price - discount > 10 AND lower(note) = "x" AND contains(note, "y") PROJECT id, upper(trim(note)) AS loud, qty + 1 AS more, fn:slug-it(title) AS slug';
	assert.deepEqual(words(computed, "function"), [
		...["lower", "contains", "upper", "trim", "slug-it"],
	]);
	assert.deepEqual(words(computed, "field"), [
		...["qty", "price", "discount", "note", "note", "id", "note", "loud", "qty", "more"],
		...["title", "slug"],
	]);
	assert.deepEqual(words(computed, "operator"), ["-", ">", "=", "+"]);
	assert.deepEqual(
		words(computed, "keyword").filter((word) => word === "AS" || word === "fn"),
		["AS", "AS", "fn", "AS"],
	);
	const grouped =
		"FROM record:a LEFT JOIN record:b ON x = y AT VALID 1 KNOWN HEAD PROJECT left.k, SUM(left.n * 2) AS total GROUP BY left.k HAVING total > 5 AND NOT total = 9 ORDER BY total";
	assert.deepEqual(words(grouped, "keyword"), [
		...["FROM", "LEFT", "JOIN", "ON", "AT", "VALID", "KNOWN", "HEAD", "PROJECT", "SUM", "AS"],
		...["GROUP", "BY", "HAVING", "AND", "NOT", "ORDER", "BY"],
	]);
	assert.deepEqual(words(grouped, "field"), [
		...["x", "y", "left.k", "left.n", "total", "left.k", "total", "total", "total"],
	]);
	assert.equal(
		layout(grouped),
		[
			"FROM record:a",
			"LEFT JOIN record:b ON x = y",
			"AT VALID 1 KNOWN HEAD",
			"PROJECT left.k, SUM(left.n * 2) AS total",
			"GROUP BY left.k",
			"HAVING total > 5 AND NOT total = 9",
			"ORDER BY total",
		].join(NL),
	);
	// A subquery has clauses of its own; the outer WHERE resumes after it,
	// and it stays on one line when the query is laid out.
	const nested =
		'FROM record:a AT VALID 1 KNOWN HEAD WHERE owner IN (FROM record:b AT VALID 1 KNOWN HEAD WHERE tier = "gold" PROJECT id) AND rank > (FROM record:a AT VALID 1 KNOWN HEAD PROJECT MIN(rank) AS low) AND done = true PROJECT name';
	assert.deepEqual(words(nested, "family"), ["record", "record", "record"]);
	assert.deepEqual(words(nested, "kind"), ["a", "b", "a"]);
	assert.deepEqual(words(nested, "field"), [
		...["owner", "tier", "id", "rank", "rank", "low", "done", "name"],
	]);
	assert.deepEqual(words(nested, "bool"), ["true"]);
	assert.equal(layout(nested).split(NL).length, 4);
	// A word named like a function is a field until a `(` follows it.
	assert.deepEqual(words("FROM record:a AT VALID 1 KNOWN HEAD PROJECT length, left", "field"), [
		"length",
		"left",
	]);
});
check("comments are skipped as the engine skips them", () => {
	const query = `-- first${NL}FROM record:a /* all */ AT VALID 1 KNOWN HEAD PROJECT id -- last`;
	const read = classify(query);
	assert.equal(read.refusal, null);
	assert.deepEqual(
		read.comments.map((comment) => query.slice(comment.from, comment.to)),
		["-- first", "/* all */", "-- last"],
	);
	assert.equal(roles(query), roles("FROM record:a AT VALID 1 KNOWN HEAD PROJECT id"));
	// Inside a word, two dashes are part of the word.
	assert.deepEqual(classify("FROM traverse:r START a:b--c").comments, []);
	const open = "FROM record:a /* never";
	assert.deepEqual(scan(open).refusal, {
		offset: open.indexOf("/*"),
		reason: "unterminated comment",
	});
	// Laying a query out would move a comment, so one that holds any is kept.
	assert.equal(layout(query), query);
});
check("highlighting continues past a refusal", () => {
	const query = 'FROM record:a AT VALID 1 KNOWN HEAD WHERE x ! "a\\q" PROJECT y';
	const { tokens, refusal } = scan(query);
	assert.deepEqual(refusal, {
		offset: query.indexOf("!"),
		reason: "unsupported query character",
	});
	assert.deepEqual(
		tokens.filter((token) => token.invalid).map((token) => query.slice(token.from, token.to)),
		["!", '"a\\q"'],
	);
	assert.deepEqual(words(query, "field"), ["x", "y"]);
});

// Layout only moves whitespace: every query in the corpus keeps its tokens, and
// laying it out twice changes nothing more.
const texts = (source) => scan(source).tokens.map((token) => source.slice(token.from, token.to));
for (const entry of golden.queries) {
	check(`${entry.name} keeps its tokens when laid out`, () => {
		const laid = layout(entry.query);
		assert.deepEqual(texts(laid), texts(entry.query));
		assert.equal(layout(laid), laid);
		assert.equal(layout(entry.query, false), entry.query.trim());
	});
}
check("layout starts each clause on its own line", () => {
	assert.equal(
		layout("FROM record:a   AT VALID 1 KNOWN HEAD WHERE x = 1 PROJECT *  LIMIT 5"),
		["FROM record:a", "AT VALID 1 KNOWN HEAD", "WHERE x = 1", "PROJECT *", "LIMIT 5"].join(NL),
	);
	assert.equal(
		layout("FROM record:a JOIN record:b ON l = r"),
		["FROM record:a", "JOIN record:b ON l = r"].join(NL),
	);
});

// The words the engine's parser at RRFlow main reads beyond the pinned
// golden: rrflow/ql/src/syntax parser.rs, nearest.rs, projection.rs, schema.rs
// and parse.rs. Each word is read in the place that parser reads it.
check("totals, grouping, nearest and patterns are read in place", () => {
	const grouped =
		'SELECT a, SUM(n) AS total FROM record:doc AT VALID HEAD KNOWN HEAD WHERE a MATCH ALL "x" GROUP BY a, b';
	assert.deepEqual(words(grouped, "field"), ["a", "n", "total", "a", "a", "b"]);
	assert.deepEqual(words(grouped, "operator"), ["MATCH", "ALL"]);
	assert.deepEqual(words(grouped, "keyword"), [
		...["SELECT", "SUM", "AS", "FROM", "AT", "VALID", "HEAD", "KNOWN", "HEAD", "WHERE"],
		...["GROUP", "BY"],
	]);
	const nearest =
		'FROM record:doc AT VALID HEAD KNOWN HEAD NEAREST TO $q METRIC DOT FUSE body MATCH "q" RRF 60';
	assert.deepEqual(words(nearest, "keyword").slice(6), [
		"NEAREST",
		"TO",
		"METRIC",
		"DOT",
		"FUSE",
		"RRF",
	]);
	assert.deepEqual(words(nearest, "field"), ["body"]);
	assert.deepEqual(words(nearest, "parameter"), ["$q"]);
	// Property names that are also keywords stay fields where fields stand.
	const named = "FROM record:doc AT VALID 1 KNOWN HEAD NEAREST TO doc:a PROJECT group, max, to";
	assert.deepEqual(words(named, "field"), ["group", "max", "to"]);
	assert.deepEqual(words(named, "reference"), ["doc", "a"]);
	const walk =
		"FROM traverse:links START doc:a TO doc:b DIRECTION BOTH DEPTH 3 EDGE WHERE w > 1 AT VALID 1 KNOWN HEAD";
	assert.deepEqual(words(walk, "reference"), ["doc", "a", "doc", "b"]);
	assert.deepEqual(
		recordIds(classify(walk).tokens).map((span) => walk.slice(span.from, span.to)),
		["doc:a", "doc:b"],
	);
	const pattern =
		"FROM pattern START EACH doc STEP links OUTGOING EDGE WHERE w > 1 STEP cites INCOMING AT VALID 1 KNOWN HEAD";
	assert.deepEqual(words(pattern, "family"), ["pattern"]);
	assert.deepEqual(words(pattern, "kind"), ["doc", "links", "cites"]);
	assert.deepEqual(words(pattern, "field"), ["w"]);
	// `START each:id` is a record named each, not `START EACH kind`.
	assert.deepEqual(words("FROM traverse:e START each:a DIRECTION BOTH DEPTH 1", "reference"), [
		"each",
		"a",
	]);
});
check("a transaction program's statements are read in place", () => {
	const program = [
		"BEGIN;",
		"TABLE person document (name string REQUIRED UNIQUE, age unsigned) OPEN;",
		"TABLE knows graph_relation FROM person | org TO person UNIQUE PAIR MAX OUT 5;",
		"DROP TABLE old;",
		"MUTATE $rows;",
		"COMMIT;",
		"FROM record:person AT VALID 1 KNOWN HEAD WHERE table = 1",
	].join(NL);
	const read = language.readScript(program);
	const tokens = classify(read.masked, read.separators).tokens;
	const roleOf = (role) =>
		tokens
			.filter((token) => token.role === role)
			.map((token) => program.slice(token.from, token.to));
	assert.deepEqual(roleOf("keyword"), [
		...["BEGIN", "TABLE", "REQUIRED", "UNIQUE", "OPEN", "TABLE", "FROM", "TO"],
		...["UNIQUE", "PAIR", "MAX", "OUT", "DROP", "TABLE", "MUTATE", "COMMIT"],
		...["FROM", "AT", "VALID", "KNOWN", "HEAD", "WHERE"],
	]);
	assert.deepEqual(roleOf("kind"), [
		"person",
		"knows",
		"person",
		"org",
		"person",
		"old",
		"person",
	]);
	assert.deepEqual(roleOf("family"), [
		"document",
		"string",
		"unsigned",
		"graph_relation",
		"record",
	]);
	assert.deepEqual(roleOf("field"), ["name", "age", "table"]);
	assert.deepEqual(roleOf("parameter"), ["$rows"]);
	// Without its separators the same text is one query, and TABLE is no statement.
	assert.equal(classify(read.masked).tokens[1].role, "word");
});
check("a program's write statements are read in place", () => {
	const program = [
		"BEGIN;",
		"TABLE prompt document (title string REQUIRED, score decimal);",
		'PUT record prompt:p1 AT VALID 1100 (title "one", score 0.5, tags ("a", true), at MAP ("low" -1, "to" null));',
		"put RELATION caused:c1 from prompt:p1 to prompt:p2 at valid 1100 until 1900 (weight -0.25);",
		"RETIRE relation caused:c1 AT VALID 1300;",
		"COMMIT;",
		"FROM record:prompt AT VALID 1200 KNOWN HEAD PROJECT title",
	].join(NL);
	const read = language.readScript(program);
	assert.deepEqual(
		read.queries.map((query) => Boolean(query.program)),
		[true, false],
	);
	const tokens = classify(read.masked, read.separators).tokens;
	const roleOf = (role) =>
		tokens
			.filter((token) => token.role === role)
			.map((token) => program.slice(token.from, token.to));
	assert.deepEqual(roleOf("keyword"), [
		...["BEGIN", "TABLE", "REQUIRED", "PUT", "AT", "VALID", "MAP"],
		...["put", "from", "to", "at", "valid", "until"],
		...["RETIRE", "AT", "VALID", "COMMIT"],
		...["FROM", "AT", "VALID", "KNOWN", "HEAD", "PROJECT"],
	]);
	assert.deepEqual(roleOf("family"), [
		...["document", "string", "decimal", "record", "RELATION", "relation", "record"],
	]);
	assert.deepEqual(roleOf("reference"), [
		...["prompt", "p1", "caused", "c1", "prompt", "p1", "prompt", "p2", "caused", "c1"],
	]);
	// A field is named where the list or a comma opens one; a keyword's name
	// there is a field, and inside a list or a map nothing is.
	assert.deepEqual(roleOf("field"), [
		...["title", "score", "title", "score", "tags", "at", "weight", "title"],
	]);
	assert.deepEqual(roleOf("number"), [
		...["1100", "0", ".5", "-1", "1100", "1900", "-0.25", "1300", "1200"],
	]);
	assert.deepEqual(roleOf("bool"), ["true"]);
	assert.deepEqual(roleOf("null"), ["null"]);
	assert.deepEqual(roleOf("kind"), ["prompt", "prompt"]);
	assert.equal(scan(read.masked).refusal, null);
	// Every address a statement writes or joins is one span, as a query's is.
	assert.deepEqual(
		recordIds(tokens).map((span) => program.slice(span.from, span.to)),
		["prompt:p1", "caused:c1", "prompt:p1", "prompt:p2", "caused:c1"],
	);
	// A statement alone is read as one; in a query, a field named put is a field.
	assert.equal(classify("PUT record a:b AT VALID 1").tokens[0].role, "keyword");
	assert.equal(
		classify("FROM record:a AT VALID 1 KNOWN HEAD WHERE put = 1").tokens.at(-3).role,
		"field",
	);
	// What follows the verb is the engine's to refuse; it is drawn as a word.
	assert.deepEqual(words("PUT vector a:b AT VALID 1 UNTIL 2", "keyword"), [
		"PUT",
		"AT",
		"VALID",
		"UNTIL",
	]);
	assert.deepEqual(words("PUT vector a:b AT VALID 1", "word"), ["vector", "a", "b"]);
});
check("layout breaks a SELECT's FROM and the newer clauses", () => {
	assert.equal(
		layout("SELECT a FROM record:x AT VALID 1 KNOWN HEAD NEAREST TO $q GROUP BY a"),
		["SELECT a", "FROM record:x", "AT VALID 1 KNOWN HEAD", "NEAREST TO $q", "GROUP BY a"].join(
			NL,
		),
	);
});

// A record address is a reference, a colon and a reference, touching.
check("record addresses are found as one span", () => {
	const query = "FROM traverse:depends_on START document:a DIRECTION BOTH PROJECT id";
	const spans = recordIds(classify(query).tokens);
	assert.deepEqual(
		spans.map((span) => query.slice(span.from, span.to)),
		["document:a"],
	);
	// Spaced out, a source's family and kind, and a field list are not addresses.
	assert.deepEqual(recordIds(classify("FROM record:a PROJECT id, from").tokens), []);
	assert.deepEqual(recordIds(classify("FROM traverse:e START a : b").tokens), []);
});

console.log(
	`rrflowQL holds: ${golden.queries.length} engine queries and ${golden.vectors.length} RRFlow vectors at ${pinned.slice(0, 8)}, ${checks} checks.`,
);
