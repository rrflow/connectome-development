import { expect, test } from "@playwright/test";

// UI only: the tool makes no engine call.
test("the command palette opens the highlight tool, which colours, formats and previews rrflowQL", async ({
	page,
}) => {
	await page.goto("/overview");
	await page.keyboard.press("ControlOrMeta+k");
	await page.getByPlaceholder("What would you like to do?").fill("Copy highlighted");
	await page.getByText("Copy highlighted code", { exact: true }).click();

	const tool = page.getByRole("dialog", { name: "Copy highlighted code" });
	await expect(tool).toBeVisible();
	await tool.locator(".cm-content").click();
	await page.keyboard.type("SELECT * FROM person WHERE age > 3;");

	const preview = tool.getByLabel("Highlighted preview");
	await expect(preview.locator("span").first()).toBeVisible();
	await expect(preview.locator("span", { hasText: "SELECT" })).toHaveAttribute(
		"style",
		/color:#/,
	);

	await tool.getByRole("button", { name: "Format" }).click();
	await expect(preview).toContainText(/SELECT \*\s*\n\s*FROM person/);
	await expect(tool.getByRole("button", { name: "Copy" })).toBeEnabled();
});
