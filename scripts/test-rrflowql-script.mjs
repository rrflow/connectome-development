/**
 * A query script is the console's format: `;` ends a query, `--` starts a note.
 * The engine is only ever sent rrflowQL, so every query read from a script
 * must be exactly the rrflowQL its author wrote, at the offsets they wrote it.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { CompletionContext } from "@codemirror/autocomplete";
import { syntaxTree } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import {
	fieldsAt,
	functionCompletions,
	parameterCompletions,
	sourceCompletions,
} from "../src/editor/rrflowql/codemirror/complete.ts";
import { rrflowql } from "../src/editor/rrflowql/codemirror/language.ts";
import { FUNCTIONS } from "../src/rrflow/ql/keywords.ts";
import { queryAt, readScript } from "../src/rrflow/ql/script.ts";

const A = "FROM record:document AT VALID 0 KNOWN HEAD PROJECT *";
const B = 'FROM relation:depends_on AT VALID 0 KNOWN HEAD WHERE note = "a;b -- c" PROJECT *';

test("a script's queries are its rrflowQL, at the offsets it was written", () => {
	const source = `-- Every document\n${A};\n\n-- Every dependency\n${B};\n`;
	const script = readScript(source);
	assert.deepEqual(
		script.queries.map((query) => query.text),
		[A, B],
	);
	for (const query of script.queries) {
		assert.equal(source.slice(query.from, query.to), query.text);
	}
	assert.equal(script.notes.length, 2);
	assert.equal(script.separators.length, 2);
	assert.equal(script.masked.length, source.length);
});

test("`;` and `--` inside a string are the string's", () => {
	const script = readScript(B);
	assert.equal(script.queries.length, 1);
	assert.equal(script.notes.length, 0);
	assert.equal(script.queries[0].text, B);
});

test("a note blanks only itself; a query can continue after one", () => {
	const source = `FROM record:document -- the kind\nAT VALID 0 KNOWN HEAD PROJECT *`;
	const [query] = readScript(source).queries;
	assert.equal(query.text, source.replace("-- the kind", " ".repeat("-- the kind".length)));
	assert.equal(query.from, 0);
	assert.equal(query.to, source.length);
});

test("`--` inside a word is the word's, as the engine reads it", () => {
	const source = "FROM record:a--b AT VALID 0 KNOWN HEAD PROJECT *";
	const script = readScript(source);
	assert.equal(script.notes.length, 0);
	assert.equal(script.queries[0].text, source);
});

test("an unterminated string runs to the end, swallowing what follows", () => {
	const source = `FROM record:document WHERE note = "open; ${A}`;
	assert.equal(readScript(source).queries.length, 1);
});

test("empty queries, blank lines and notes alone send nothing", () => {
	assert.deepEqual(readScript("").queries, []);
	assert.deepEqual(readScript(" ;; \n-- only a note\n;").queries, []);
});

test("the query at a position is the one it is in, else the nearest before it", () => {
	const source = `${A};\n\n${B}`;
	const script = readScript(source);
	assert.equal(queryAt(script, 3)?.text, A);
	assert.equal(queryAt(script, A.length + 1)?.text, A);
	assert.equal(queryAt(script, source.length)?.text, B);
	assert.equal(queryAt(readScript("  "), 1), null);
});

test("the script language marks notes and separators and still reads rrflowQL", () => {
	const source = `-- note\n${A};`;
	const state = EditorState.create({ doc: source, extensions: [rrflowql({ script: true })] });
	const names = [];
	syntaxTree(state).iterate({
		enter: (node) => {
			names.push(node.name);
		},
	});
	assert.ok(names.includes("Note"));
	assert.ok(names.includes("Separator"));
	assert.ok(names.includes("Keyword"));
	const plain = EditorState.create({ doc: source, extensions: [rrflowql()] });
	const plainNames = [];
	syntaxTree(plain).iterate({ enter: (node) => plainNames.push(node.name) });
	// Outside a script the line is the engine's own comment, drawn the same
	// way; a `;` is not a separator there.
	assert.ok(plainNames.includes("Note"));
	assert.ok(!plainNames.includes("Separator"));
});

test("a BEGIN … COMMIT program is one query, its separators kept", () => {
	const program =
		"BEGIN;\nTABLE note document (title string REQUIRED);\n-- write one\nMUTATE $row;\nCOMMIT;";
	const source = `${A};\n${program}\n${B};`;
	const script = readScript(source);
	assert.deepEqual(
		script.queries.map((query) => Boolean(query.program)),
		[false, true, false],
	);
	const [, joined] = script.queries;
	assert.equal(
		joined.text,
		"BEGIN;\nTABLE note document (title string REQUIRED);\n            \nMUTATE $row;\nCOMMIT;",
	);
	assert.equal(joined.from, source.indexOf("BEGIN"));
	assert.equal(source.slice(joined.from, joined.to), program.slice(0, -1));
	// An offset in the program text is the same offset from the program's start.
	assert.equal(source[joined.from + joined.text.indexOf("MUTATE")], "M");
	assert.equal(queryAt(script, source.indexOf("$row")), joined);
});

test("a program that defines, writes and relates is one request; the read after it is another", () => {
	const program = [
		"BEGIN;",
		"TABLE prompt document (title string REQUIRED);",
		"TABLE caused graph_relation FROM prompt TO prompt;",
		'PUT record prompt:p1 AT VALID 1100 (title "one; still one");',
		'PUT record prompt:p2 AT VALID 1100 UNTIL 1900 (title "two");',
		"PUT relation caused:c1 FROM prompt:p1 TO prompt:p2 AT VALID 1100; -- the link",
		"RETIRE relation caused:c1 AT VALID 1300;",
		"COMMIT;",
	].join("\n");
	const read = "FROM record:prompt AT VALID 1200 KNOWN HEAD PROJECT title";
	const script = readScript(`${program}\n${read};`);
	assert.deepEqual(
		script.queries.map((query) => [Boolean(query.program), query.text]),
		[
			[true, program.replace("-- the link", " ".repeat("-- the link".length))],
			[false, read],
		],
	);
	// A write statement outside BEGIN is its own request, for the engine to refuse.
	const loose = readScript('PUT record prompt:p1 AT VALID 1 (title "x"); COMMIT;').queries;
	assert.deepEqual(
		loose.map((query) => Boolean(query.program)),
		[false, false],
	);
});

test("CANCEL ends a program; one with no end runs to the end of the script", () => {
	assert.equal(
		readScript("begin; DROP TABLE note; cancel;").queries[0].text,
		"begin; DROP TABLE note; cancel;",
	);
	const open = readScript(`BEGIN; DROP TABLE note; ${A}`).queries;
	assert.equal(open.length, 1);
	assert.equal(open[0].program, true);
	assert.equal(open[0].text, `BEGIN; DROP TABLE note; ${A}`);
});

test("field names complete where a query names a field, from the sources it reads", () => {
	const fields = {
		"record:prompt": ["id", "title", "score"],
		"relation:answers": ["id", "from_id", "weight"],
	};
	assert.deepEqual(fieldsAt("FROM record:prompt WHERE ti", fields), {
		typed: 2,
		names: ["id", "title", "score"],
		functions: [...FUNCTIONS],
	});
	// A value goes after HAVING, a comparison and an operator too; ON and BY
	// take a field, so no function is offered there.
	assert.equal(fieldsAt("FROM record:prompt PROJECT id HAVING sc", fields)?.typed, 2);
	assert.equal(fieldsAt("FROM record:prompt WHERE score > ti", fields)?.typed, 2);
	assert.equal(fieldsAt("FROM record:prompt PROJECT score * sc", fields)?.typed, 2);
	assert.equal(fieldsAt("FROM record:prompt PROJECT upper(ti", fields)?.typed, 2);
	assert.deepEqual(fieldsAt("FROM record:prompt ORDER BY ", fields)?.functions, []);
	assert.deepEqual(
		fieldsAt("FROM record:prompt JOIN relation:answers ON ", fields)?.functions,
		[],
	);
	assert.deepEqual(fieldsAt("FROM record:prompt WHERE title = $t AND ", fields)?.typed, 0);
	assert.deepEqual(fieldsAt("FROM record:prompt PROJECT id, sc", fields)?.typed, 2);
	assert.deepEqual(fieldsAt("from record:prompt order by ", fields)?.names, [
		"id",
		"title",
		"score",
	]);
	// A JOIN adds its source's fields after the first's.
	assert.deepEqual(fieldsAt("FROM record:prompt JOIN relation:answers ON ", fields)?.names, [
		"id",
		"title",
		"score",
		"from_id",
		"weight",
	]);
	// Only the query the cursor is in counts.
	assert.equal(fieldsAt("FROM record:prompt; FROM record:other WHERE ", fields), null);
	// No field goes after FROM, or in a query with no known source.
	assert.equal(fieldsAt("FROM record:prompt", fields), null);
	assert.equal(fieldsAt("FROM record:missing WHERE ", fields), null);
	// A word that only ends in a clause keyword is not one.
	assert.equal(fieldsAt("FROM record:prompt WHERE title = $band ", fields), null);
});

/** What a completion source offers at the end of `text`. */
function offered(source, text) {
	const context = new CompletionContext(EditorState.create({ doc: text }), text.length, true);
	return source(context)?.options.map((option) => option.label) ?? null;
}

test("the Editors preferences turn kind and parameter suggestions off", () => {
	const kinds = () => ({ record: ["document", "note"] });
	const names = () => ["at", "cursor"];
	assert.deepEqual(offered(sourceCompletions(kinds), "FROM record:d"), ["document", "note"]);
	assert.ok(offered(sourceCompletions(kinds), "FROM rec").includes("record"));
	assert.deepEqual(offered(parameterCompletions(names), "AT VALID $"), ["$at", "$cursor"]);
	// A stored function is offered from `fn:` on, and nowhere else.
	const own = functionCompletions(() => ["double", "slug-it"]);
	assert.deepEqual(offered(own, "PROJECT fn:d"), ["fn:double", "fn:slug-it"]);
	assert.equal(own({ matchBefore: () => null }), null);
	// A write statement's FROM and TO name a record, not a source to read.
	assert.equal(offered(sourceCompletions(kinds), "PUT relation caused:c1 FROM rec"), null);
	assert.equal(offered(sourceCompletions(kinds), "BEGIN; put relation a:b from record:d"), null);
	assert.ok(
		offered(sourceCompletions(kinds), "PUT record a:b AT VALID 1; FROM rec").includes("record"),
	);
	assert.equal(
		offered(
			sourceCompletions(kinds, () => false),
			"FROM record:d",
		),
		null,
	);
	assert.equal(
		offered(
			sourceCompletions(kinds, () => false),
			"FROM rec",
		),
		null,
	);
	assert.equal(
		offered(
			parameterCompletions(names, () => false),
			"AT VALID $",
		),
		null,
	);
});
