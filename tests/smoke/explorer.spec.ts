import { expect, type Page, test } from "@playwright/test";
import { createDiagnosticProfiles, openDiagnosticWorkbench } from "./support/diagnostic";

interface Capture {
	queryRequests: () => { query: string }[];
	changeRequests: () => { mutations: Record<string, unknown>[] }[];
	commits: () => number;
}

const capture = <T>(page: Page, read: (test: Capture) => T) =>
	page.evaluate((source) => {
		const test = (window as unknown as { __diagnosticCaptureTest: Capture })
			.__diagnosticCaptureTest;
		return new Function("test", `return (${source})(test)`)(test);
	}, read.toString()) as Promise<T>;

async function openExplorer(page: Page) {
	const { profileA, profileB } = await createDiagnosticProfiles(page);
	await openDiagnosticWorkbench(page, profileA, profileB);
	await page.getByRole("button", { name: "Knowledge", exact: true }).click();
	await page.getByRole("tab", { name: "Tables", exact: true }).click();
	await expect(page.getByText("Choose a table on the left.", { exact: false })).toBeVisible();
}

async function openTable(page: Page, table: string) {
	await page.getByText(table, { exact: true }).first().click();
	await expect(page.getByText("Record Explorer", { exact: true })).toBeVisible();
}

async function writeContents(page: Page, json: string) {
	const editor = page.locator(".mantine-Drawer-body .cm-content").first();
	await editor.click();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.insertText(json);
}

test("the Explorer lists the project's tables and shows a table's records typed and linked", async ({
	page,
}) => {
	await openExplorer(page);
	for (const table of ["document", "links_to", "location"]) {
		await expect(page.getByText(table, { exact: true }).first()).toBeVisible();
	}

	await openTable(page, "document");
	await expect(page.getByText("2 rows", { exact: true })).toBeVisible();
	await expect(page.getByRole("cell", { name: "Ada", exact: true })).toBeVisible();
	await expect(page.getByText("Model: relational", { exact: true })).toBeVisible();
	// The engine counts the rows, then reads one page at the cursor it counted at.
	const reads = (await capture(page, (test) => test.queryRequests())).slice(-2);
	const counted = reads[0]?.query.match(
		/^FROM record:document AT VALID (\d+) KNOWN HEAD PROJECT COUNT\(\*\)$/,
	);
	expect(counted).not.toBeNull();
	expect(reads[1]?.query).toBe(
		`FROM record:document AT VALID ${counted?.[1]} KNOWN 27 PROJECT * LIMIT 25 OFFSET 0`,
	);

	// A column header orders the rows in the engine; again reverses them.
	await page.getByRole("columnheader", { name: "title", exact: true }).click();
	await expect
		.poll(async () => (await capture(page, (test) => test.queryRequests())).at(-1)?.query)
		.toMatch(/ PROJECT \* ORDER BY title ASC LIMIT 25 OFFSET 0$/);
	await page.getByRole("columnheader", { name: "title", exact: true }).click();
	await expect
		.poll(async () => (await capture(page, (test) => test.queryRequests())).at(-1)?.query)
		.toMatch(/ PROJECT \* ORDER BY title DESC NULLS LAST LIMIT 25 OFFSET 0$/);
	await expect(page.getByRole("row").nth(1)).toContainText("Alan");

	await openTable(page, "links_to");
	await expect(page.getByRole("columnheader", { name: "from", exact: true })).toBeVisible();
	await expect(page.getByRole("columnheader", { name: "to", exact: true })).toBeVisible();

	await openTable(page, "location");
	await page
		.getByText(/40° 00' 00(\.0)?" N/)
		.first()
		.click();
	await expect(page.getByText("Geography explorer", { exact: true })).toBeVisible();
	await expect(page.getByText("Longitude: -73.0000, Latitude: 40.0000")).toBeVisible();
});

test("a record opens in the inspector, and an edit is previewed before it is written", async ({
	page,
}) => {
	await openExplorer(page);
	await openTable(page, "document");
	await page.getByRole("cell", { name: "Ada", exact: true }).click();

	const details = page.getByRole("complementary", { name: "Details" });
	await expect(details.getByText("ada", { exact: true }).first()).toBeVisible();
	await expect(details.getByText("Outgoing relations", { exact: true })).toBeVisible();
	await expect(details.getByText("alan", { exact: true }).first()).toBeVisible();

	await details.getByRole("button", { name: "Edit record" }).click();
	await expect(page.getByText("Record editor", { exact: true })).toBeVisible();
	await writeContents(page, '{ "title": "Ada Lovelace", "group": "one" }');
	await page.getByRole("button", { name: "Preview changes", exact: true }).click();
	await expect(page.getByText("Write record", { exact: true })).toBeVisible();
	expect(await capture(page, (test) => test.commits())).toBe(0);

	await page.getByRole("button", { name: "Save", exact: true }).click();
	await expect(page.getByText("Record editor", { exact: true })).toBeHidden();
	expect(await capture(page, (test) => test.commits())).toBe(1);
	const [mutation] =
		(await capture(page, (test) => test.changeRequests())).at(-1)?.mutations ?? [];
	expect(mutation).toMatchObject({
		mutation: "put_record",
		reference: { kind: "document", id: "ada" },
		properties: {
			title: { type: "string", value: "Ada Lovelace" },
			group: { type: "string", value: "one" },
		},
	});
});

test("a record is created and another retired, each through the engine's preview", async ({
	page,
}) => {
	await openExplorer(page);
	await openTable(page, "document");

	await page.getByRole("button", { name: "Create record" }).first().click();
	await expect(page.getByText("Record creator", { exact: true })).toBeVisible();
	await page.locator(".mantine-Drawer-body").getByLabel("Id", { exact: true }).fill("grace");
	await writeContents(page, '{ "title": "Grace", "group": "three" }');
	await page.getByRole("button", { name: "Preview record", exact: true }).click();
	await page.getByRole("button", { name: "Create record", exact: true }).last().click();
	await expect(page.getByText("Record creator", { exact: true })).toBeHidden();
	const [created] =
		(await capture(page, (test) => test.changeRequests())).at(-1)?.mutations ?? [];
	expect(created).toMatchObject({
		mutation: "put_record",
		reference: { kind: "document", id: "grace" },
	});

	await page.getByRole("cell", { name: "Alan", exact: true }).click({ button: "right" });
	await page.getByText("Retire record", { exact: true }).click();
	const dialog = page.getByRole("dialog", { name: "Retire record" });
	await expect(dialog.getByText(/The engine accepted 1 write/)).toBeVisible();
	await dialog.getByRole("button", { name: "Retire", exact: true }).click();
	await expect(dialog).toBeHidden();
	const [retired] =
		(await capture(page, (test) => test.changeRequests())).at(-1)?.mutations ?? [];
	expect(retired).toMatchObject({
		mutation: "retire_data",
		model: "relational",
		target: { identity: "reference", reference: { kind: "document", id: "alan" } },
	});
	expect(await capture(page, (test) => test.commits())).toBe(2);
});

test("a field chosen as the record form opens keeps the typing", async ({ page }) => {
	await openExplorer(page);
	await openTable(page, "document");
	// Chosen as soon as it is there, before the contents editor asks for the focus.
	await page.evaluate(() => {
		const chosen = new MutationObserver(() => {
			const id = document.querySelector<HTMLInputElement>(
				'input[placeholder="Leave empty to generate"]',
			);
			if (!id) return;
			chosen.disconnect();
			id.focus();
		});
		chosen.observe(document.body, { childList: true, subtree: true });
	});
	await page.getByRole("button", { name: "Create record" }).first().click();
	const id = page.locator(".mantine-Drawer-body").getByLabel("Id", { exact: true });
	await expect(id).toBeFocused();
	// Longer than the editor goes on asking.
	await page.waitForTimeout(500);
	await page.keyboard.type("grace");
	await expect(id).toHaveValue("grace");
});

test("a page number left empty and a page length chosen again change nothing", async ({ page }) => {
	await openExplorer(page);
	await openTable(page, "document");
	const number = page.getByRole("textbox", { name: "Page", exact: true });
	await expect(number).toHaveValue("1");
	await number.fill("");
	await number.blur();
	await expect(number).toHaveValue("1");
	const length = page.getByRole("textbox", { name: "Page length", exact: true });
	await length.click();
	await page.getByRole("option", { name: "25 Results per page", exact: true }).click();
	await expect(length).toHaveValue("25 Results per page");
	await expect(page.getByText("of 1 pages", { exact: true })).toBeVisible();
	await expect(page.getByRole("cell", { name: "Ada", exact: true })).toBeVisible();
});

test("a new record never takes an id another record has", async ({ page }) => {
	await openExplorer(page);
	await openTable(page, "document");
	await page.getByRole("button", { name: "Create record" }).first().click();
	const form = page.locator(".mantine-Drawer-body");
	const id = form.getByLabel("Id", { exact: true });
	const preview = page.getByRole("button", { name: "Preview record", exact: true });
	await writeContents(page, '{ "title": "Grace", "group": "three" }');
	await expect(preview).toBeEnabled();
	await id.fill("ada");
	await expect(form.getByText("A record has this id.", { exact: false })).toBeVisible();
	await expect(preview).toBeDisabled();
	// What cannot be pressed does not have the look of the main action.
	await expect(preview).toHaveCSS("background-image", "none");
	await id.fill("grace");
	await expect(form.getByText("A record has this id.", { exact: false })).toBeHidden();
	await expect(preview).toBeEnabled();
});

test("what is typed into a record stays when the engine's records change", async ({ page }) => {
	await openExplorer(page);
	await openTable(page, "document");
	await page.getByRole("cell", { name: "Ada", exact: true }).click({ button: "right" });
	await page.getByText("Edit record", { exact: true }).click();
	await writeContents(page, '{ "title": "Ada L.", "group": "one" }');
	await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
	await page.waitForTimeout(500);
	await expect(page.locator(".mantine-Drawer-body .cm-content")).toContainText("Ada L.");
	await page.getByRole("button", { name: "Revert changes", exact: true }).click();
	await expect(page.locator(".mantine-Drawer-body .cm-content")).toContainText('"Ada"');
});

test("a column is ordered by from the keyboard, and says how it is ordered", async ({ page }) => {
	await openExplorer(page);
	await openTable(page, "document");
	const header = page.getByRole("columnheader", { name: "title", exact: true });
	await header.getByRole("button").focus();
	await page.keyboard.press("Enter");
	await expect(header).toHaveAttribute("aria-sort", "ascending");
	await page.keyboard.press("Enter");
	await expect(header).toHaveAttribute("aria-sort", "descending");
	await page.keyboard.press("Enter");
	await expect(header).not.toHaveAttribute("aria-sort");
});
