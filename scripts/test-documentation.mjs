/*
 * The Documentation view's pure parts, over the requests the native layer
 * really builds (`src/rrflow/fixtures/documented-calls.json`, written and
 * verified by the native tests): which articles a table gets, which tables
 * the picker offers, and that every printed example carries exactly the
 * request the engine contract produced.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
	documentedTables,
	GUIDE_ARTICLES,
	guideEntries,
} from "../src/features/documentation/services/guide.ts";
import { requestExamples } from "../src/features/documentation/services/request-examples.ts";
import { EXAMPLE_LANGUAGES } from "../src/shared/config/example-languages.ts";

const calls = JSON.parse(
	readFileSync(new URL("../src/rrflow/fixtures/documented-calls.json", import.meta.url), "utf8"),
);
const target = { endpoint: "http://127.0.0.1:9477", instance: "instance-a" };
const call = (topic) => calls.find((candidate) => candidate.topic === topic);

/** The first balanced JSON object in `text` at or after `from`. */
function jsonIn(text, from = 0) {
	const start = text.indexOf("{", from);
	let depth = 0;
	let inString = false;
	for (let index = start; index < text.length; index++) {
		const character = text[index];
		if (inString) {
			if (character === "\\") index++;
			else if (character === '"') inString = false;
		} else if (character === '"') inString = true;
		else if (character === "{") depth++;
		else if (character === "}" && --depth === 0)
			return JSON.parse(text.slice(start, index + 1));
	}
	throw new Error("no JSON object found");
}

test("the native fixture holds the eleven requests the guide has articles for", () => {
	assert.deepEqual(
		calls.map((entry) => entry.topic),
		GUIDE_ARTICLES.map((article) => article.topic),
	);
	const entries = guideEntries(calls);
	assert.equal(entries.length, 11);
	for (const { article, call: shown } of entries) {
		assert.equal(shown.topic, article.topic);
		assert.ok(article.body("document").length > 40, article.topic);
	}
});

test("a table gets only the articles its requests exist for", () => {
	const readOnly = calls.filter((entry) => !entry.topic.startsWith("write"));
	assert.deepEqual(
		guideEntries(readOnly).map(({ article }) => article.topic),
		["session", "schema", "rows", "fields", "filter", "search-index", "search", "live"],
	);
	assert.deepEqual(guideEntries([]), []);
});

test("the picker offers the tables the engine reads by rows, and remembers one", () => {
	const tables = [
		{ name: "links_to", model: "graph_relation" },
		{ name: "embedding", model: "vector" },
		{ name: "document", model: "relational" },
		{ name: "observed", model: "event" },
		{ name: "sample", model: "time_series" },
	];
	assert.deepEqual(documentedTables(tables, ""), {
		names: ["document", "links_to", "observed"],
		selected: "document",
	});
	assert.equal(documentedTables(tables, "observed").selected, "observed");
	// A remembered table that is gone, or was never documentable, is not kept.
	assert.equal(documentedTables(tables, "embedding").selected, "document");
	assert.deepEqual(documentedTables([], "document"), { names: [], selected: null });
});

test("curl sends the whole request body the native layer built, unchanged", () => {
	for (const entry of calls) {
		const example = requestExamples(entry, target).cli;
		assert.match(example, /curl -s -X POST "http:\/\/127.0.0.1:9477\/v1\//, entry.topic);
		const body = example.slice(
			example.indexOf("<<'JSON'\n") + 9,
			example.lastIndexOf("\nJSON"),
		);
		assert.deepEqual(JSON.parse(body), entry.envelope, entry.topic);
	}
	assert.match(requestExamples(call("session"), target).cli, /Authorization: ApiKey \$API_KEY/);
	assert.match(requestExamples(call("rows"), target).cli, /X-RRD-Session: \$SESSION/);
	const commit = requestExamples(call("write-commit"), target).cli;
	assert.match(commit, /\/v1\/transactions\/\$TRANSACTION\/commit/);
	assert.match(commit, /\$TRANSACTION is the transaction_id from the begin request's answer/);
});

test("every SDK example passes exactly the payload the native layer built", () => {
	for (const entry of calls) {
		const examples = requestExamples(entry, target);
		for (const { value } of EXAMPLE_LANGUAGES) {
			if (value === "cli") continue;
			const example = examples[value];
			// The payload is the first JSON object after the client is made.
			const after = example.search(/RrdClient\(|NewClient\(/);
			assert.deepEqual(
				jsonIn(example, after + 1 + example.slice(after).indexOf("\n")),
				entry.envelope.payload,
				`${entry.topic} ${value}`,
			);
			assert.ok(
				example.includes(entry.operation) || value !== "js",
				`${entry.topic} ${value}`,
			);
		}
	}
});

test("each language says what the engine requires of the request", () => {
	const commit = requestExamples(call("write-commit"), target);
	const rows = requestExamples(call("rows"), target);
	const session = requestExamples(call("session"), target);
	const required = {
		js: [/idempotencyKey: /, /deadlineUnixMs: /, /pathParameters: \{ transaction: /, /session/],
		py: [
			/idempotency_key=/,
			/deadline_unix_ms=/,
			/path_parameters=\{"transaction": /,
			/session=session/,
		],
		go: [
			/IdempotencyKey: /,
			/Deadline: /,
			/PathParameters: map\[string\]string\{"transaction": /,
			/Session: session/,
		],
		java: [/"<unique key>"/, /Instant\.now\(\)/, /Map\.of\("transaction", /, /session, null\)/],
		csharp: [/IdempotencyKey = /, /Deadline = /, /\["transaction"\] = /, /Session = session/],
	};
	for (const [language, patterns] of Object.entries(required)) {
		for (const pattern of patterns) assert.match(commit[language], pattern, language);
		// A read carries no key and no deadline.
		assert.doesNotMatch(rows[language], /unique key|eadline/, language);
		// A session is opened with the API key, not with a session.
		assert.match(session[language], /api key/, language);
		assert.doesNotMatch(session[language], /session comes from/, language);
	}
});

test("every client and engine reference points into the engine's public repository", async () => {
	const { ENGINE_DOCS, ENGINE_REFERENCES } = await import(
		"../src/shared/config/example-languages.ts"
	);
	assert.equal(ENGINE_DOCS, "https://github.com/rrflow/rrflow-development/blob/main");
	for (const { docs } of [...EXAMPLE_LANGUAGES, ...ENGINE_REFERENCES]) {
		assert.match(docs, /^docs\/reference\/[A-Za-z/-]+\.md$/);
	}
});
