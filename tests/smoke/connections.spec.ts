import { expect, type Page, test } from "@playwright/test";

const name = (page: Page) => page.getByPlaceholder("Connection name");
const runtime = (page: Page) => page.getByRole("button", { name: "Save & connect to RRD" });
const enterprise = (page: Page) => page.getByText("Enterprise control plane", { exact: true });

test.beforeEach(async ({ page }) => {
	// No engine answers; the form is what is tested.
	await page.route(/localhost:9477/, (route) => route.abort());
	await page.goto("/connections/create", { waitUntil: "domcontentloaded" });
	await expect(page.getByText("Connect to RRFlow", { exact: true })).toBeVisible();
});

test("a name typed for a connection stays when its kind is changed", async ({ page }) => {
	await name(page).fill("Atlas");
	await page.getByLabel("RRD host").fill("localhost:9500");
	await enterprise(page).click();
	await expect(page.getByLabel("Control-plane host")).toBeVisible();
	await expect(name(page)).toHaveValue("Atlas");
	await page.getByText("RRD runtime", { exact: true }).click();
	await expect(name(page)).toHaveValue("Atlas");
	await expect(page.getByLabel("RRD host")).toHaveValue("localhost:9500");
});

test("a connection that was not saved is not listed", async ({ page }) => {
	await page.evaluate(() => {
		IDBObjectStore.prototype.put = () => {
			throw new Error("the disk is full");
		};
	});
	await name(page).fill("Nobody's engine");
	await runtime(page).click();
	await expect(page.getByRole("alert").getByText("the disk is full")).toBeVisible();
	await page.getByRole("button", { name: "Back", exact: true }).click();
	await expect(page).not.toHaveURL(/create/);
	await expect(page.getByText("Nobody's engine")).toHaveCount(0);
});

test("Enter in a field saves, and a form that cannot be saved says why", async ({ page }) => {
	await name(page).fill("");
	await expect(runtime(page)).toBeDisabled();
	await expect(page.getByText("Give the project a name.", { exact: true })).toBeVisible();
	await name(page).fill("Atlas");
	await expect(page.getByText("Give the project a name.", { exact: true })).toBeHidden();
	await name(page).press("Enter");
	await expect(page).not.toHaveURL(/create/);
});

test("a project folder with a space in its name can be typed", async ({ page }) => {
	const folder = page.getByLabel("Project folder (optional)");
	await folder.pressSequentially("C:\\My Projects\\atlas ");
	await folder.blur();
	await expect(folder).toHaveValue("C:\\My Projects\\atlas");
});

test("a saved connection is changed in its window, and the change is kept", async ({ page }) => {
	await name(page).fill("Atlas");
	await runtime(page).click();
	await expect(page).not.toHaveURL(/create/);
	await page.goto("/overview");
	await page.getByLabel("Options for Atlas").click();
	await page.getByRole("menuitem", { name: "Edit connection", exact: true }).click();
	const editor = page.getByRole("dialog").filter({ hasText: "Edit connection" });
	await expect(name(page)).toHaveValue("Atlas");
	await name(page).fill("Atlas two");
	await editor.getByLabel("RRD host").fill("localhost:9500");
	await editor.getByRole("button", { name: "Save changes", exact: true }).click();
	await expect(editor).toBeHidden();
	await page.reload();
	await expect(page.getByText("Atlas two", { exact: true })).toBeVisible();
	await expect(page.getByText("localhost:9500", { exact: true })).toBeVisible();
});

test("a project's menu is reached and opened from the keyboard", async ({ page }) => {
	await name(page).fill("Atlas");
	await runtime(page).click();
	await expect(page).not.toHaveURL(/create/);
	await page.goto("/overview");
	const card = page.getByRole("button", { name: /^Atlas/ });
	await card.focus();
	await page.keyboard.press("Tab");
	await expect(page.getByLabel("Options for Atlas")).toBeFocused();
	await page.keyboard.press("Enter");
	await expect(page.getByRole("menuitem", { name: "Duplicate", exact: true })).toBeVisible();
	await expect(page).toHaveURL(/overview/);
});
