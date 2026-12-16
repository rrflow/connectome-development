import { expect, type Page, test } from "@playwright/test";

/** The window around the views: finders, settings and what they save. */

async function open(page: Page) {
	await page.goto("/", { waitUntil: "domcontentloaded" });
	await expect(page.getByRole("button", { name: /^Search/ }).first()).toBeVisible();
}

async function palette(page: Page) {
	await page.keyboard.press("Control+k");
	const field = page.getByPlaceholder("What would you like to do?");
	await expect(field).toBeFocused();
	return field;
}

async function settings(page: Page, tab: string) {
	await page.getByRole("button", { name: "Settings", exact: true }).first().click();
	const window = page.getByRole("dialog");
	await window.getByRole("button", { name: tab, exact: true }).click();
	await expect(window.getByRole("heading", { name: tab, exact: true })).toBeVisible();
	return window;
}

test("the command palette is searched, stepped through and chosen from the keyboard", async ({
	page,
}) => {
	await open(page);
	const field = await palette(page);
	const rows = page.locator("[data-finder-row]");
	const chosen = page.locator("[data-finder-row][class*=selected]");
	await expect(chosen).toHaveCount(1);
	const ids = await rows.evaluateAll((all) =>
		all.map((row) => row.getAttribute("data-finder-row")),
	);
	expect(ids.length).toBeGreaterThan(3);
	await page.keyboard.press("ArrowDown");
	await expect(chosen).toHaveAttribute("data-finder-row", ids[1] ?? "");
	// It wraps from the first row to the last.
	await page.keyboard.press("ArrowUp");
	await page.keyboard.press("ArrowUp");
	await expect(chosen).toHaveAttribute("data-finder-row", ids.at(-1) ?? "");

	await field.fill("zzzz no such command");
	await expect(page.getByText("No matching commands found")).toBeVisible();
	await field.fill("open settings");
	await page.keyboard.press("Enter");
	await expect(page.getByRole("dialog").getByPlaceholder("Search preferences")).toBeVisible();
});

test("every settings tab opens, and a search narrows what it lists", async ({ page }) => {
	await open(page);
	const window = await settings(page, "Keybindings");
	for (const [tab, text] of [
		["Templates", "Connection templates make it easier"],
		["Backup & Restore", "Backup your configuration"],
		["OSS Licenses", "Package"],
		["About", "RRFlow engine repository"],
	]) {
		await window.getByRole("button", { name: tab, exact: true }).click();
		await expect(window.getByText(text).first()).toBeVisible();
	}
	await window.getByRole("button", { name: "Preferences", exact: true }).click();
	await window.getByPlaceholder("Search preferences").fill("zzzz");
	await expect(window.getByText("No preferences matched your search")).toBeVisible();
	await window.getByRole("button", { name: "Close settings" }).click();
	await expect(window).toBeHidden();
});

test("a template is made, duplicated, edited and removed", async ({ page }) => {
	await open(page);
	const window = await settings(page, "Templates");
	const row = (name: string) => window.getByRole("button", { name, exact: true });
	await window.getByRole("button", { name: "New template", exact: true }).click();
	const editor = page.getByRole("dialog").filter({ hasText: "Specify an icon and name" });
	const name = editor.getByRole("textbox").first();
	await name.fill("Local lab");
	await editor.getByRole("button", { name: "Create", exact: true }).click();
	await expect(editor).toBeHidden();
	await expect(window.getByText("Local lab", { exact: true })).toBeVisible();

	await window.getByLabel("Options for Local lab").click();
	await page.getByRole("menuitem", { name: "Duplicate" }).click();
	await expect(window.getByText(/^Local lab/)).toHaveCount(2);

	await window.getByText("Local lab", { exact: true }).click();
	await expect(editor.getByRole("button", { name: "Save changes" })).toBeVisible();
	await editor.getByRole("textbox").first().fill("Renamed lab");
	await editor.getByRole("button", { name: "Save changes" }).click();
	await expect(window.getByText("Renamed lab", { exact: true })).toBeVisible();

	await window.getByLabel("Options for Renamed lab").click();
	await page.getByRole("menuitem", { name: "Delete" }).click();
	await page
		.getByRole("button", { name: /^(Remove|Continue|Confirm|Delete)/ })
		.last()
		.click();
	await expect(window.getByText("Renamed lab", { exact: true })).toHaveCount(0);
	await expect(row("New template")).toBeVisible();
});
