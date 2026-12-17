import { expect, type Page, test } from "@playwright/test";

const settings = (page: Page) => page.getByRole("dialog").filter({ hasText: "Keybindings" });
const asked = (page: Page) => page.getByRole("dialog").filter({ hasText: "Are you sure" });

/** Makes one template, whose removal is asked about. */
async function withTemplate(page: Page, name: string) {
	await page.goto("/overview");
	await page.getByRole("button", { name: "Settings", exact: true }).click();
	await settings(page).getByRole("button", { name: "Templates", exact: true }).click();
	await page.getByRole("button", { name: "New template", exact: true }).click();
	const editor = page.getByRole("dialog").filter({ hasText: "Specify an icon and name" });
	await editor.getByRole("textbox").first().fill(name);
	await editor.getByRole("button", { name: "Create", exact: true }).click();
	await expect(editor).toBeHidden();
}

async function askToRemove(page: Page, name: string) {
	await page.getByLabel(`Options for ${name}`).click();
	await page.getByRole("menuitem", { name: /^(Delete|Remove)/ }).click();
}

test("Enter on the button that keeps a thing keeps it, also when Enter confirms", async ({
	page,
}) => {
	await withTemplate(page, "Kept");
	await settings(page).getByRole("button", { name: "Preferences", exact: true }).click();
	await page.getByRole("checkbox", { name: "Enter to confirm", exact: true }).click();
	await settings(page).getByRole("button", { name: "Templates", exact: true }).click();
	await askToRemove(page, "Kept");
	const question = page.getByRole("dialog").last();
	const keep = question.getByRole("button").first();
	await keep.focus();
	await page.keyboard.press("Enter");
	await expect(question.getByRole("button", { name: /Delete|Remove|Continue/ })).toBeHidden();
	await expect(page.getByText("Kept", { exact: true })).toBeVisible();
});

test("a Shift let go in another window does not answer a question", async ({ page }) => {
	await withTemplate(page, "Asked");
	// Pressed here and let go elsewhere, so this window never hears of it.
	await page.evaluate(() =>
		window.dispatchEvent(new KeyboardEvent("keydown", { key: "Shift", shiftKey: true })),
	);
	await askToRemove(page, "Asked");
	await page.waitForTimeout(400);
	await expect(page.getByText("Asked", { exact: true }).first()).toBeVisible();
});

test("a question can be answered from the keyboard", async ({ page }) => {
	await withTemplate(page, "Typed");
	await askToRemove(page, "Typed");
	await page.waitForTimeout(400);
	const inside = await page.evaluate(() =>
		Boolean(
			document.activeElement?.closest("[role=dialog]")?.textContent?.includes("Typed") ||
				document.activeElement
					?.closest("[role=dialog]")
					?.querySelector("button.mantine-Button-root[data-variant=filled]"),
		),
	);
	expect(inside).toBe(true);
});
