import { expect, type Page, test } from "@playwright/test";
import { createDiagnosticProfiles, openDiagnosticWorkbench } from "./support/diagnostic";

interface Capture {
	documentationRequests: () => { table: string }[];
}

const capture = <T>(page: Page, read: (test: Capture) => T) =>
	page.evaluate((source) => {
		const test = (window as unknown as { __diagnosticCaptureTest: Capture })
			.__diagnosticCaptureTest;
		return new Function("test", `return (${source})(test)`)(test);
	}, read.toString()) as Promise<T>;

async function openDocumentation(page: Page) {
	const { profileA, profileB } = await createDiagnosticProfiles(page);
	await openDiagnosticWorkbench(page, profileA, profileB);
	await page.getByRole("button", { name: "System", exact: true }).click();
	await page.getByRole("tab", { name: "API reference", exact: true }).click();
	await expect(page).toHaveURL(/\/system\/api$/);
}

const article = (page: Page, topic: string) => page.locator(`[data-guide="${topic}"]`);

test("the Documentation view guides a reader through one of the project's own tables", async ({
	page,
}) => {
	await openDocumentation(page);
	await expect(page.getByText("Your data", { exact: true })).toBeVisible();

	// The picker offers the tables the engine reads by rows and asks the
	// native layer for the first one's requests.
	const picker = page.getByRole("textbox", { name: "Table", exact: true });
	await expect(picker).toHaveValue("document");
	expect(await capture(page, (test) => test.documentationRequests())).toContainEqual({
		table: "document",
	});

	// Every article the table has a request for, in reading order.
	const titles = await page
		.locator("[data-guide]")
		.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-guide")));
	expect(titles).toEqual([
		"session",
		"schema",
		"rows",
		"fields",
		"filter",
		"search-index",
		"search",
		"live",
		"write-begin",
		"write-preview",
		"write-commit",
	]);

	// curl prints the request the native layer built: its path, its headers
	// and its whole body.
	await expect(article(page, "session")).toContainText("Authorization: ApiKey $API_KEY");
	await expect(article(page, "rows")).toContainText("/v1/query");
	await expect(article(page, "rows")).toContainText(
		"FROM record:document AT VALID 1700000000000 KNOWN HEAD PROJECT * LIMIT 10",
	);
	await expect(article(page, "filter")).toContainText("WHERE group = $value");
	await expect(article(page, "search-index")).toContainText("/v1/query/indexes/ensure");
	await expect(article(page, "search-index")).toContainText('"kind": "bm25"');
	await expect(article(page, "search")).toContainText('WHERE group MATCH \\"example\\"');
	await expect(article(page, "live")).toContainText("/v1/query/live/poll");
	await expect(article(page, "live")).toContainText('"after_cursor": 0');
	await expect(article(page, "write-commit")).toContainText(
		"/v1/transactions/$TRANSACTION/commit",
	);
	await expect(article(page, "write-commit")).toContainText(
		"<operation_sha256 from the preview>",
	);
	await expect(article(page, "write-commit")).toContainText("deadline_unix_ms");
});

test("the guide and the reference follow one language, and another table asks again", async ({
	page,
}) => {
	await openDocumentation(page);
	await expect(article(page, "rows")).toContainText("curl -s -X POST");

	// The guide and the reference each carry the selector; they are one setting.
	const languages = page.getByRole("textbox", { name: "Example language", exact: true });
	await expect(languages).toHaveCount(2);
	await languages.first().click();
	await page.getByRole("option", { name: "Python", exact: true }).click();
	await expect(article(page, "rows")).toContainText("from rrd_client import RequestOptions");
	await expect(article(page, "rows")).toContainText('client.call("query-execute", payload');
	await expect(article(page, "write-commit")).toContainText("deadline_unix_ms=");
	await expect(article(page, "rows")).not.toContainText("curl");
	// One setting holds the language, so the reference's selector shows it too.
	await expect(languages.last()).toHaveValue("Python");

	const picker = page.getByRole("textbox", { name: "Table", exact: true });
	await picker.click();
	await page.getByRole("option", { name: "links_to", exact: true }).click();
	await expect(picker).toHaveValue("links_to");
	await expect
		.poll(() => capture(page, (test) => test.documentationRequests()))
		.toContainEqual({ table: "links_to" });

	// The saved connection keeps the choice, so a later visit opens on it.
	await page.getByRole("tab", { name: "Policies and preferences", exact: true }).click();
	await page.getByRole("tab", { name: "API reference", exact: true }).click();
	await expect(page.getByRole("textbox", { name: "Table", exact: true })).toHaveValue("links_to");
});

test("the palette opens the API reference with its examples in a chosen language", async ({
	page,
}) => {
	const { profileA, profileB } = await createDiagnosticProfiles(page);
	await openDiagnosticWorkbench(page, profileA, profileB);

	await page.keyboard.press("ControlOrMeta+k");
	await page.getByPlaceholder("What would you like to do?").fill("Show API examples in Python");
	await page.getByText("Show API examples in Python", { exact: true }).click();

	await expect(page).toHaveURL(/\/system\/api$/);
	const languages = page.getByRole("textbox", { name: "Example language", exact: true });
	await expect(languages.first()).toHaveValue("Python");
	await expect(languages.last()).toHaveValue("Python");
});

test("a language tile sets every example's language and links that client's reference", async ({
	page,
}) => {
	await openDocumentation(page);
	const tiles = page.getByRole("radiogroup", { name: "Client language" });
	await tiles.getByRole("radio", { name: /Go/ }).click();
	await expect(tiles.getByRole("radio", { name: /Go/ })).toHaveAttribute("aria-checked", "true");
	const languages = page.getByRole("textbox", { name: "Example language", exact: true });
	await expect(languages.last()).toHaveValue("Go");
	await expect(page.getByRole("button", { name: "Visit the Go reference" })).toBeVisible();
	await expect(page.getByRole("button", { name: "rrflowQL" })).toBeVisible();
});
