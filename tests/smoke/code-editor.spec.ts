import { expect, type Page, test } from "@playwright/test";

/** The editor itself, in the one place that needs no engine. */
async function openTool(page: Page) {
	await page.keyboard.press("ControlOrMeta+k");
	await page.getByPlaceholder("What would you like to do?").fill("Copy highlighted");
	await page.getByText("Copy highlighted code", { exact: true }).click();
	const tool = page.getByRole("dialog", { name: "Copy highlighted code" });
	await expect(tool).toBeVisible();
	return tool;
}

const choose = async (page: Page, field: string, option: string) => {
	await page.getByRole("textbox", { name: field, exact: true }).click();
	await page.getByRole("option", { name: option, exact: true }).click();
};

test("typing can still be undone after the language of the text is changed", async ({ page }) => {
	await page.goto("/overview");
	const tool = await openTool(page);
	const text = tool.locator(".cm-content");
	await text.click();
	await page.keyboard.type("first");
	await page.waitForTimeout(600);
	// One input, so it is one step to undo however slowly the machine types: key by key, a
	// loaded machine spread the letters over more than one undo step and the last one alone was undone.
	await page.keyboard.insertText(" second");
	await choose(page, "Language", "JSON");
	await expect(text).toHaveText("first second");
	await text.click();
	await page.keyboard.press("ControlOrMeta+z");
	await expect(text).toHaveText("first");
});

test("the cursor stays where a person types while deep parts are folded", async ({ page }) => {
	await page.goto("/overview");
	await page.getByRole("button", { name: "Settings", exact: true }).click();
	const depth = page.getByRole("textbox", { name: "Auto-collapse depth", exact: true });
	await depth.fill("1");
	await depth.blur();
	await page.getByRole("button", { name: "Close settings" }).click();

	const tool = await openTool(page);
	await choose(page, "Language", "JSON");
	await tool.locator(".cm-content").click();
	await page.keyboard.type("[1,");
	await page.keyboard.press("Enter");
	await page.keyboard.type("2, 3");
	await expect(tool.getByLabel("Highlighted preview")).toHaveText(/^\[1,\s*2, 3\s*\]$/);
});

test("what is typed the moment an editor appears is not lost", async ({ page }) => {
	await page.goto("/overview");
	await page.evaluate(() => {
		const appeared = new MutationObserver(() => {
			const text = document.querySelector<HTMLElement>("[role=dialog] .cm-content");
			if (!text) return;
			appeared.disconnect();
			text.focus();
			document.execCommand("insertText", false, "quick");
		});
		appeared.observe(document.body, { childList: true, subtree: true });
	});
	const tool = await openTool(page);
	await expect(tool.locator(".cm-content")).toHaveText("quick");
	await expect(tool.getByLabel("Highlighted preview")).toHaveText("quick");
});
