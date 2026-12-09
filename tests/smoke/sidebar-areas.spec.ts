import { expect, test } from "@playwright/test";

// UI only: hiding an area makes no engine call.
test("a project area can be hidden from the sidebar and shown again", async ({ page }) => {
	await page.goto("/overview");
	const navigation = page.getByRole("navigation", { name: "Project areas" });
	const knowledge = navigation.getByRole("button", { name: "Knowledge", exact: true });
	await expect(knowledge).toBeVisible();

	await navigation.getByRole("button", { name: "Knowledge views" }).click();
	await page.getByRole("menuitem", { name: "Hide from the sidebar" }).click();
	await expect(knowledge).toHaveCount(0);

	await navigation.getByRole("button", { name: "1 hidden area", exact: true }).click();
	await page.getByRole("menuitem", { name: "Show Knowledge" }).click();
	await expect(knowledge).toBeVisible();
	await expect(navigation.getByRole("button", { name: "1 hidden area" })).toHaveCount(0);
});
