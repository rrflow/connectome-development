/**
 * The Schema view's diagram, read from the shape RRD's `rrd_schema` command
 * returns (`src-tauri/src/rrd.rs`): which tables become nodes, which links a
 * relation or event draws, which kinds are named but not declared, and the
 * definition a reader copies.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	CARD_PROPERTIES,
	neighbourhood,
	nodeCard,
	nodeLabel,
	propertyRows,
	schemaGraph,
	tableDefinition,
} from "../src/features/knowledge/models/schema-graph.ts";

const note = {
	name: "note",
	model: "document",
	mode: "strict",
	additional_properties: false,
	properties: {
		table: {},
		record: {
			properties: {
				title: { value_type: "string", required: true },
				body: { value_type: "string", required: false },
			},
			allow_additional_properties: false,
			unique_properties: ["title"],
		},
		relation: null,
		event: null,
	},
};
const cites = {
	name: "cites",
	model: "graph_relation",
	mode: "strict",
	additional_properties: false,
	domain: "research",
	tags: [{ category: "stage", tag: "draft" }],
	properties: {
		table: {},
		record: null,
		relation: {
			from: ["note"],
			to: ["note", "source"],
			properties: { weight: { value_type: "decimal", required: false } },
			allow_additional_properties: false,
			unique_pair: true,
			max_outgoing: 10,
			on_delete_from: "cascade",
		},
		event: null,
	},
};
const edited = {
	name: "edited",
	model: "event",
	mode: "strict",
	additional_properties: false,
	properties: {
		table: {},
		record: null,
		relation: null,
		event: { subject_required: true, subject_types: ["note"], properties: {} },
	},
};

test("every table is a node; a relation links its ends through itself", () => {
	const graph = schemaGraph([note, cites, edited]);
	assert.deepEqual(
		graph.nodes.map((node) => [node.id, node.model]),
		[
			["note", "document"],
			["cites", "graph_relation"],
			["edited", "event"],
			["source", "undeclared"],
		],
	);
	assert.deepEqual(
		graph.edges.map((edge) => edge.id),
		["from:note->cites", "to:cites->note", "to:cites->source", "subject:edited->note"],
	);
});

test("a kind named by a relation but declared by no table is flagged", () => {
	const graph = schemaGraph([note, cites, edited]);
	assert.deepEqual(graph.missing, ["source"]);
	assert.deepEqual(graph.warnings, [
		{ table: "cites", message: 'Names kind "source", which no table declares.' },
	]);
});

test("a relation table without ends or definition is warned about, not drawn", () => {
	const bare = { ...cites, name: "bare", properties: { table: {}, relation: null } };
	const open = {
		...cites,
		name: "open",
		properties: { table: {}, relation: { from: [], to: [] } },
	};
	const graph = schemaGraph([bare, open]);
	assert.equal(graph.edges.length, 0);
	assert.deepEqual(
		graph.warnings.map((warning) => warning.message),
		[
			"No relation definition is installed.",
			"Declares no kind a relation may start at.",
			"Declares no kind a relation may end at.",
		],
	);
});

test("property rows carry type, required, unique and where each is declared", () => {
	assert.deepEqual(propertyRows(note), [
		{ name: "body", value_type: "string", required: false, unique: false, source: "record" },
		{ name: "title", value_type: "string", required: true, unique: true, source: "record" },
	]);
	assert.deepEqual(propertyRows(cites), [
		{
			name: "weight",
			value_type: "decimal",
			required: false,
			unique: false,
			source: "relation",
		},
	]);
});

test("the definition is the table plus its specialised schema, in the engine's shape", () => {
	assert.deepEqual(tableDefinition(cites), {
		tables: {
			cites: {
				model: "graph_relation",
				mode: "strict",
				properties: {},
				allow_additional_properties: false,
			},
		},
		relations: { cites: cites.properties.relation },
		organisation: {
			kind_domains: { cites: "research" },
			kind_tags: { cites: [{ category: "stage", tag: "draft" }] },
		},
	});
	assert.equal(tableDefinition(note).relations, undefined);
});

test("the neighbourhood follows links both ways", () => {
	const graph = schemaGraph([note, cites, edited]);
	assert.deepEqual([...neighbourhood(graph, "edited", 1)].sort(), ["edited", "note"]);
	assert.deepEqual([...neighbourhood(graph, "edited", 2)].sort(), ["cites", "edited", "note"]);
});

test("a node shows its name, or its name with its property and index counts", () => {
	assert.equal(nodeLabel("note", note, "name", 2), "note");
	assert.equal(nodeLabel("note", note, "summary", 2), "note (2 properties, 2 indexes)");
	assert.equal(nodeLabel("note", note, "summary", 1), "note (2 properties, 1 index)");
	assert.equal(nodeLabel("ghost", undefined, "summary", 0), "ghost");
});

test("a fields card lists each property with its type, and a relation's ends", () => {
	assert.equal(nodeLabel("note", note, "fields", 2), "note");
	assert.deepEqual(nodeCard(note), {
		lines: ["body: string", "title: string, required"],
		dashed: false,
	});
	assert.deepEqual(nodeCard(cites)?.lines, ["from note", "to note, source", "weight: decimal"]);
	assert.deepEqual(nodeCard(edited), { lines: ["No properties declared."], dashed: false });
	assert.equal(nodeCard(undefined), undefined);
});

test("a fields card is dashed for a table that is not strict and caps its property lines", () => {
	const properties = Object.fromEntries(
		Array.from({ length: CARD_PROPERTIES + 2 }, (_, i) => [
			`p${String(i).padStart(2, "0")}`,
			{ value_type: "", required: false },
		]),
	);
	const loose = {
		...note,
		mode: "flexible",
		properties: { ...note.properties, record: { properties } },
	};
	const card = nodeCard(loose);
	assert.equal(card?.dashed, true);
	assert.equal(card?.lines.length, CARD_PROPERTIES + 1);
	assert.equal(card?.lines[0], "p00: none");
	assert.equal(card?.lines.at(-1), "and 2 more properties");
});
