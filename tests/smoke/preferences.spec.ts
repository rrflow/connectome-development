import { expect, type Page, test } from "@playwright/test";

const openPreferences = async (page: Page) => {
	await page.getByRole("button", { name: "Settings", exact: true }).click();
	await page.getByRole("textbox", { name: "Theme", exact: true }).waitFor();
};

test("a preference is kept, a number stays in its range, and a search finds one", async ({
	page,
}) => {
	await page.goto("/overview");
	await openPreferences(page);

	// Each field is named for its preference.
	const confirms = page.getByRole("checkbox", { name: "Enter to confirm", exact: true });
	await expect(confirms).not.toBeChecked();
	await confirms.click();
	await expect(confirms).toBeChecked();

	const kept = page.getByRole("textbox", { name: "Calls kept", exact: true });
	await expect(kept).toHaveValue("300");
	await kept.fill("");
	await kept.fill("999999");
	await kept.blur();
	await expect(kept).toHaveValue("10000");

	const orientation = page.getByRole("textbox", { name: "Orientation", exact: true });
	await orientation.click();
	await page.getByRole("option", { name: "Horizontal", exact: true }).click();
	await expect(orientation).toHaveValue("Horizontal");

	// A browser has no window of its own to pin.
	await expect(page.getByRole("checkbox", { name: "Always on top", exact: true })).toHaveCount(0);

	// What was saved is what the next visit reads.
	await page.waitForTimeout(600);
	await page.reload();
	await openPreferences(page);
	await expect(confirms).toBeChecked();
	await expect(kept).toHaveValue("10000");
	await expect(orientation).toHaveValue("Horizontal");

	await page.getByPlaceholder("Search preferences").fill("calls kept");
	await expect(kept).toBeVisible();
	await expect(orientation).toHaveCount(0);
});
