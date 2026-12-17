import { expect, type Page, test } from "@playwright/test";
import { createDiagnosticProfiles, openDiagnosticWorkbench } from "./support/diagnostic";

interface Capture {
	queryRequests: () => { query: string; parameters: Record<string, unknown> }[];
	liveRequests: () => { stream: { kind: string; query?: string; parameters?: unknown } }[];
	calls: () => string[];
}

const capture = <T>(page: Page, read: (test: Capture) => T) =>
	page.evaluate((source) => {
		const test = (window as unknown as { __diagnosticCaptureTest: Capture })
			.__diagnosticCaptureTest;
		return new Function("test", `return (${source})(test)`)(test);
	}, read.toString()) as Promise<T>;

async function openQueryView(page: Page) {
	const { profileA, profileB } = await createDiagnosticProfiles(page);
	await openDiagnosticWorkbench(page, profileA, profileB);
	await page.getByRole("button", { name: "Query", exact: true }).click();
	await page.getByRole("tab", { name: "Query", exact: true }).click();
	await expect(page.locator("#tabs").getByText("rrflowQL basics", { exact: true })).toBeVisible();
}

async function writeScript(page: Page, script: string) {
	await page.getByRole("button", { name: "New query", exact: true }).click();
	const editor = page.locator(".cm-content").first();
	await editor.click();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.insertText(script);
}

async function resultMode(page: Page, mode: string) {
	await page.getByRole("button", { name: "Change result mode", exact: true }).click();
	await page.getByRole("menuitem", { name: new RegExp(`^${mode}`) }).click();
}

const run = (page: Page) =>
	page.getByRole("button", { name: "Run query", exact: true }).first().click();

test("a script runs query by query, its notes never sent, in every result mode", async ({
	page,
}) => {
	await openQueryView(page);
	const before = (await capture(page, (test) => test.queryRequests())).length;
	await writeScript(
		page,
		[
			"-- Every document, then its dependencies",
			"FROM record:document AT VALID 0 KNOWN HEAD PROJECT * LIMIT 5;",
			"",
			"-- The snapshot's entries",
			'FROM traverse:source-tree-contains START source-tree-snapshot:"s" DIRECTION OUTGOING DEPTH 1 AT VALID 0 KNOWN HEAD PROJECT *;',
		].join("\n"),
	);
	await run(page);
	await expect
		.poll(async () => (await capture(page, (test) => test.queryRequests())).length)
		.toBe(before + 2);
	const sent = (await capture(page, (test) => test.queryRequests())).slice(-2);
	expect(sent.map((request) => request.query)).toEqual([
		"FROM record:document AT VALID 0 KNOWN HEAD PROJECT * LIMIT 5",
		'FROM traverse:source-tree-contains START source-tree-snapshot:"s" DIRECTION OUTGOING DEPTH 1 AT VALID 0 KNOWN HEAD PROJECT *',
	]);

	// Combined: one header per query.
	const results = page.locator(".cm-content").nth(1);
	await expect(results).toContainText("-------- Query 1 (1 row,");
	await expect(results).toContainText("-------- Query 2 (1 row,");
	await expect(
		page.getByRole("button", { name: /Change how queries with no rows show/ }),
	).toHaveText("2 results");

	// Individual: one query at a time, with what it cost.
	await resultMode(page, "Individual");
	await expect(page.getByText(/answered in [0-9.]+ ms round trip/)).toBeVisible();
	await page.getByRole("button", { name: "Change result", exact: true }).click();
	await page.getByRole("menuitem", { name: /Query 2/ }).click();
	await expect(page.locator(".cm-content").nth(1)).toContainText('"relation_kind"');

	// Table: typed cells under sortable columns, with exports.
	await resultMode(page, "Table");
	await expect(page.getByRole("columnheader", { name: "from_kind" })).toBeVisible();
	await expect(page.getByRole("cell", { name: "source-tree-snapshot" })).toBeVisible();
	await expect(page.getByRole("button", { name: "Export as CSV" })).toBeEnabled();
	await expect(page.getByRole("button", { name: "Parquet" })).toBeEnabled();

	// Graph: the traversal's two records and the relation between them.
	await resultMode(page, "Graph");
	await expect(page.getByText("2 records", { exact: true })).toBeVisible();
	await expect(page.getByText("1 edges", { exact: true })).toBeVisible();

	// Plan: how the engine chose to answer.
	await resultMode(page, "Plan");
	await expect(page.getByText("How the engine answered")).toBeVisible();
	await expect(page.getByText("kind_prefix", { exact: true })).toBeVisible();
});

test("Live mode follows a query with its variables until it is stopped", async ({ page }) => {
	await openQueryView(page);
	await writeScript(page, "FROM record:document AT VALID $at KNOWN HEAD PROJECT *");
	await page.getByRole("button", { name: "Infer variables from query", exact: true }).click();
	const variables = page.locator(".cm-content").nth(1);
	await variables.click();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.insertText('{"at": 9}');
	await resultMode(page, "Live");
	await run(page);
	await expect
		.poll(async () => (await capture(page, (test) => test.liveRequests())).at(-1)?.stream)
		.toEqual({
			kind: "query",
			query: "FROM record:document AT VALID $at KNOWN HEAD PROJECT *",
			parameters: { at: { type: "unsigned", value: 9 } },
		});
	await expect(page.getByText("ADDED", { exact: true })).toBeVisible();
	await expect(page.getByText(/record:document:followed/).first()).toBeVisible();
	await page.getByRole("button", { name: "Stop listening" }).click();
	await expect
		.poll(async () =>
			(await capture(page, (test) => test.calls())).some((call) =>
				call.startsWith("rrd_live_close"),
			),
		)
		.toBe(true);
	// What was received stays; nothing is followed any more.
	await expect(page.getByRole("button", { name: "Stop listening" })).toBeHidden();
	await expect(page.getByText("ADDED", { exact: true })).toBeVisible();
});

test("a query can be saved, and every run is in the history", async ({ page }) => {
	await openQueryView(page);
	const query = "FROM record:document AT VALID 0 KNOWN HEAD PROJECT id LIMIT 3";
	await writeScript(page, query);
	await run(page);
	await expect(page.locator(".cm-content").nth(1)).toContainText("-------- Query 1");

	await page.getByRole("button", { name: "Save query", exact: true }).click();
	const name = page.getByRole("textbox", { name: "Name", exact: true });
	await name.fill("Three documents");
	await page.getByRole("button", { name: "Save", exact: true }).click();
	await page.getByText("Saved queries", { exact: true }).click();
	await expect(page.getByText("Three documents", { exact: true })).toBeVisible();
	await page.keyboard.press("Escape");

	await page.getByText("Query history", { exact: true }).click();
	const drawer = page.getByRole("dialog");
	await expect(drawer).toContainText(query);
	await page.keyboard.press("Escape");

	// The edit buffer is long. The recorder and its warning must use the
	// rrflowQL actually selected for this run.
	const selected = "FROM record:document AT VALID 1 KNOWN HEAD PROJECT id LIMIT 1";
	await page.locator(".cm-content").first().click();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.insertText(
		`FROM record:document AT VALID 0 KNOWN HEAD PROJECT id${" ".repeat(7500)}LIMIT 2;\n${selected}`,
	);
	const warning = page.getByRole("img", { name: "Run exceeds query history limit" });
	await expect(warning).toBeVisible();
	await page.keyboard.press("Shift+Home");
	await expect(warning).toHaveCount(0);
	await page.getByRole("button", { name: "Run selection", exact: true }).first().click();
	await page.getByText("Query history", { exact: true }).click();
	await expect(drawer).toContainText(selected);
	await drawer.getByRole("button", { name: "History entry actions" }).first().click();
	await page.getByRole("menuitem", { name: "Remove from history" }).click();
	await expect(drawer).not.toContainText(selected);
	await expect(drawer).toContainText(query);
});

test("a query is saved as it reads now, renamed, and duplicated with its script", async ({
	page,
}) => {
	await openQueryView(page);
	const tabs = page.locator("#tabs");
	const query = "FROM record:document AT VALID 0 KNOWN HEAD PROJECT title LIMIT 7";
	await writeScript(page, query);
	// At once, before the tab's own copy of the script is written.
	await page.getByRole("button", { name: "Save query", exact: true }).click();
	await page.getByRole("textbox", { name: "Name", exact: true }).fill("Seven titles");
	await page.getByRole("button", { name: "Save", exact: true }).click();
	await page.getByText("Saved queries", { exact: true }).click();
	const drawer = page.getByRole("dialog");
	await drawer.getByText("Seven titles", { exact: true }).click();
	await expect(drawer).toContainText("PROJECT title LIMIT 7");
	await drawer.getByText("Seven titles", { exact: true }).click({ button: "right" });
	await page.getByRole("button", { name: "Open in new tab" }).last().click();
	await expect(tabs.getByText("Seven titles", { exact: true })).toBeVisible();

	// A double click renames; Escape leaves the name as it was.
	await tabs.getByText("Seven titles", { exact: true }).dblclick();
	const name = tabs.getByRole("textbox", { name: "Name" });
	await name.fill("Dropped name");
	await page.keyboard.press("Escape");
	await expect(tabs.getByText("Seven titles", { exact: true })).toBeVisible();
	await tabs.getByText("Seven titles", { exact: true }).dblclick();
	await name.fill("Titles of seven");
	await page.keyboard.press("Enter");
	await expect(tabs.getByText("Titles of seven", { exact: true })).toBeVisible();

	await tabs.getByText("Titles of seven", { exact: true }).click({ button: "right" });
	await page.getByRole("button", { name: "Duplicate", exact: true }).click();
	await expect(tabs.getByText(/^Titles of seven/)).toHaveCount(2);
	await expect(page.locator(".cm-content").first()).toContainText("PROJECT title LIMIT 7");
	// Closing the others leaves one.
	await tabs
		.getByText(/^Titles of seven/)
		.last()
		.click({ button: "right" });
	await page.getByRole("button", { name: "Close others", exact: true }).click();
	await expect(tabs.getByText("rrflowQL basics", { exact: true })).toHaveCount(0);
	await expect(tabs.getByText(/^Titles of seven/)).toHaveCount(1);
});

test("clearing the history and deleting a saved query are asked about", async ({ page }) => {
	await openQueryView(page);
	const query = "FROM record:document AT VALID 0 KNOWN HEAD PROJECT id LIMIT 3";
	await writeScript(page, query);
	await run(page);
	await expect(page.locator(".cm-content").nth(1)).toContainText("-------- Query 1");
	await page.getByRole("button", { name: "Save query", exact: true }).click();
	await page.getByRole("textbox", { name: "Name", exact: true }).fill("Three documents");
	await page.getByRole("button", { name: "Save", exact: true }).click();

	await page.getByText("Query history", { exact: true }).click();
	const history = page.locator(".mantine-Drawer-content").filter({ hasText: "Query history" });
	await history.getByRole("button", { name: "Clear history", exact: true }).click();
	await page.getByRole("button", { name: "Keep it", exact: true }).click();
	await expect(history).toContainText(query);
	await history.getByRole("button", { name: "Clear history", exact: true }).click();
	const question = page.getByRole("dialog").filter({ hasText: "cannot be brought back" });
	await question.getByRole("button", { name: "Clear history", exact: true }).click();
	await expect(history).not.toContainText(query);
	await page.keyboard.press("Escape");

	await page.getByText("Saved queries", { exact: true }).click();
	const saved = page.locator(".mantine-Drawer-content").filter({ hasText: "Saved queries" });
	const entry = saved.getByText("Three documents", { exact: true });
	await entry.click({ button: "right" });
	await page.getByText("Delete query", { exact: true }).click();
	await page.getByRole("button", { name: "Keep it", exact: true }).click();
	await expect(entry).toBeVisible();
	await entry.click({ button: "right" });
	await page.getByText("Delete query", { exact: true }).click();
	await question.getByRole("button", { name: "Delete query", exact: true }).click();
	await expect(entry).toHaveCount(0);
});
