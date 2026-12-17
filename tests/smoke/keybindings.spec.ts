import { expect, type Page, test } from "@playwright/test";

async function openKeybindings(page: Page) {
	await page.getByRole("button", { name: "Settings", exact: true }).click();
	const window = page.getByRole("dialog").filter({ hasText: "Keybindings" });
	await window.getByRole("button", { name: "Keybindings", exact: true }).click();
	return window;
}

/** Records `keys` for the command a search finds, and leaves the editor open. */
async function record(page: Page, command: string, keys: string) {
	const window = await openKeybindings(page);
	await window.getByPlaceholder("Search commands").fill(command);
	await window
		.getByRole("button", { name: /^(Edit|Add) keybinding$/ })
		.first()
		.click();
	await page.getByPlaceholder("Listening for input...").press(keys);
}

const save = async (page: Page) => {
	await page.getByRole("button", { name: "Save", exact: true }).click();
	await page.getByRole("button", { name: "Close settings" }).click();
};

const editorScale = async (page: Page) => {
	await page.getByRole("button", { name: "Settings", exact: true }).click();
	const field = page.getByRole("textbox", { name: "Editor scale", exact: true });
	const value = await field.inputValue();
	await page.getByRole("button", { name: "Close settings" }).click();
	return value;
};

test("a shortcut on a digit or a sign runs its command", async ({ page }) => {
	await page.goto("/overview");
	for (const keys of ["Control+Alt+Digit7", "Control+Alt+Period"]) {
		await record(page, "Create new connection", keys);
		await save(page);
		await page.keyboard.press(keys);
		await expect(page, keys).toHaveURL(/\/connections\/create$/);
		await page.goto("/overview");
	}
});

test("the standard zoom shortcuts change the editor's zoom", async ({ page }) => {
	await page.goto("/overview");
	expect(await editorScale(page)).toBe("100%");
	await page.keyboard.press("Control+Shift+Minus");
	expect(await editorScale(page)).toBe("90%");
	await page.keyboard.press("Control+Shift+Equal");
	expect(await editorScale(page)).toBe("100%");
});

test("a shortcut another command has is named before it is saved", async ({ page }) => {
	await page.goto("/overview");
	await record(page, "Create new connection", "Control+k");
	await expect(page.getByText("Conflicting keybindings", { exact: true })).toBeVisible();
	await expect(page.getByText("Open Connectome Search", { exact: true })).toBeVisible();
});
