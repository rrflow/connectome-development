/**
 * The Parameters view's rules: names, the statements it writes, and what it
 * stops before the engine is asked.
 *
 *   node --experimental-strip-types --test scripts/test-parameters.mjs
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	copyName,
	draftChanged,
	draftOf,
	dropStatement,
	matchingParameters,
	parameterNameError,
	parameterStatement,
	parametersOf,
	program,
	quoted,
	valueTextProblem,
} from "../src/features/query/parameters/services/parameters.ts";

const stored = [
	{ name: "regions", valueType: "list", valueText: '("north", "south")', description: "" },
	{ name: "tax_rate", valueType: "decimal", valueText: "0.2", description: "VAT, as a fraction" },
];

test("rows from the engine become parameters, read from their typed values", () => {
	assert.deepEqual(
		parametersOf([
			{
				// The display text beside the typed values is not what is read:
				// it is cut short and spells an absent description "null".
				values: { parameter: "tax_rate", value_text: "0.…", description: "null" },
				typed: {
					parameter: { type: "string", value: "tax_rate" },
					value_type: { type: "string", value: "decimal" },
					value_text: { type: "string", value: "0.2" },
					description: { type: "null" },
				},
			},
		]),
		[{ name: "tax_rate", valueType: "decimal", valueText: "0.2", description: "" }],
	);
});

test("a name is what a query writes after $, and is not taken", () => {
	const taken = ["tax_rate"];
	assert.equal(parameterNameError("", taken), undefined);
	assert.equal(parameterNameError("rate_2", taken), undefined);
	assert.match(parameterNameError("bad-name", taken), /letters, digits and _/);
	assert.match(parameterNameError("a.b", taken), /letters, digits and _/);
	assert.match(parameterNameError("x".repeat(65), taken), /at most 64/);
	assert.match(parameterNameError("tax_rate", taken), /already has that name/);
	assert.equal(copyName("tax_rate", taken), "tax_rate_copy");
	assert.equal(copyName("tax_rate", ["tax_rate", "tax_rate_copy"]), "tax_rate_copy2");
	// A copy of the longest name still fits the engine's 64.
	assert.ok(copyName("x".repeat(64), []).length <= 64);
});

test("the statements are the engine's, with strings escaped", () => {
	assert.equal(quoted('a "b" \\ c'), '"a \\"b\\" \\\\ c"');
	assert.equal(
		parameterStatement({ name: "tax_rate", valueText: " 0.25 ", description: "" }),
		"PARAM tax_rate VALUE 0.25",
	);
	assert.equal(
		parameterStatement({
			name: "greeting",
			valueText: '"hi; there"',
			description: ' say "hi" ',
		}),
		'PARAM greeting VALUE "hi; there" DESCRIPTION "say \\"hi\\""',
	);
	assert.equal(dropStatement("tax_rate"), "DROP PARAM tax_rate");
	assert.equal(program("DROP PARAM x", true), "BEGIN; DROP PARAM x; COMMIT;");
	assert.equal(program("DROP PARAM x", false), "BEGIN; DROP PARAM x; CANCEL;");
});

test("only what would break the statement apart is stopped here", () => {
	assert.match(valueTextProblem("  "), /Type a value/);
	assert.match(valueTextProblem("1; DROP PARAM x"), /ends a statement/);
	assert.match(valueTextProblem('"never closed'), /never closed/);
	assert.match(valueTextProblem('"ends on an escape \\"'), /never closed/);
	// A ; or a quote inside a string is part of the string.
	assert.equal(valueTextProblem('"a; b"'), undefined);
	assert.equal(valueTextProblem('("x\\"y;", 2)'), undefined);
	// Whether it is a value is the engine's to say.
	assert.equal(valueTextProblem("north"), undefined);
});

test("a draft is changed when its value or description differs", () => {
	const draft = draftOf(stored[1]);
	assert.equal(draftChanged(draft, stored[1]), false);
	assert.equal(draftChanged({ ...draft, valueText: " 0.2 " }, stored[1]), false);
	assert.equal(draftChanged({ ...draft, valueText: "0.3" }, stored[1]), true);
	assert.equal(draftChanged({ ...draft, description: "" }, stored[1]), true);
	assert.equal(draftChanged(draft, undefined), true);
});

test("search reads names and descriptions in any case", () => {
	assert.deepEqual(matchingParameters(stored, ""), stored);
	assert.deepEqual(matchingParameters(stored, "REG"), [stored[0]]);
	assert.deepEqual(matchingParameters(stored, "vat"), [stored[1]]);
	assert.deepEqual(matchingParameters(stored, "nothing"), []);
});
