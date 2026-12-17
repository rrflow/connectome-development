/**
 * The command palette's "Explore table" commands list the open project's
 * tables from the database read the project layout keeps
 * (src/shell/commands/project-tables.ts).
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { cachedTables } from "../src/shell/commands/project-tables.ts";

const database = (...names) => ({
	tables: names.map((name) => ({ name, model: "document", mode: "strict" })),
});

test("no project, or no read yet, lists no tables", () => {
	const client = new QueryClient();
	assert.equal(cachedTables(client, undefined), "");
	assert.equal(cachedTables(client, "alpha"), "");
});

test("only the open project's read counts, not one whose id it prefixes", () => {
	const client = new QueryClient();
	client.setQueryData(["rrd-database", "alpha:inst:1"], database("note", "cites"));
	client.setQueryData(["rrd-database", "alpha2:inst:1"], database("other"));
	assert.equal(cachedTables(client, "alpha"), "note\ncites");
	assert.equal(cachedTables(client, "alpha2"), "other");
});

test("the newest session's read wins", async () => {
	const client = new QueryClient();
	client.setQueryData(["rrd-database", "alpha:inst:1"], database("old"));
	await new Promise((resolve) => setTimeout(resolve, 5));
	client.setQueryData(["rrd-database", "alpha:inst:2"], database("new"));
	assert.equal(cachedTables(client, "alpha"), "new");
});

test("other reads of the project are ignored", () => {
	const client = new QueryClient();
	client.setQueryData(["rrd-schema", "alpha:inst:1"], database("schema-only"));
	assert.equal(cachedTables(client, "alpha"), "");
});

test("a name two models use is offered once", () => {
	const client = new QueryClient();
	client.setQueryData(["rrd-database", "alpha:inst:1"], database("note", "cites", "note"));
	assert.equal(cachedTables(client, "alpha"), "note\ncites");
});
