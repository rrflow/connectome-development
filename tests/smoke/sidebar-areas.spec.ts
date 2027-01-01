import { expect, test } from "@playwright/test";
import { createDiagnosticProfiles, openDiagnosticWorkbench } from "./support/diagnostic";

/** Longer than the sidebar waits before it shows an area's views. */
const SHOWN_AFTER = 600;

// UI only: hiding an area makes no engine call.
test("a project area can be hidden from the sidebar and shown again", async ({ page }) => {
	await page.goto("/overview");
	const navigation = page.getByRole("navigation", { name: "Project areas" });
	const knowledge = navigation.getByRole("button", { name: "Knowledge", exact: true });
	await expect(knowledge).toBeVisible();

	await knowledge.hover();
	// Its views are named, with what each is for, without opening the area.
	await expect(page.getByRole("menuitem", { name: /^Tables/ })).toBeVisible();
	await page.getByRole("menuitem", { name: "Hide from the sidebar" }).click();
	await expect(knowledge).toHaveCount(0);

	await navigation.getByRole("button", { name: "1 hidden area", exact: true }).click();
	await page.getByRole("menuitem", { name: "Show Knowledge" }).click();
	await expect(knowledge).toBeVisible();
	await expect(navigation.getByRole("button", { name: "1 hidden area" })).toHaveCount(0);
});

test("the menu of an area opening and closing leaves the focus where it was", async ({ page }) => {
	await page.goto("/overview");
	const search = page.getByPlaceholder("Search projects...");
	await search.click();
	const navigation = page.getByRole("navigation", { name: "Project areas" });
	await navigation.getByRole("button", { name: "Access", exact: true }).hover();
	const menu = page.getByRole("menuitem", { name: /^Principals/ });
	await expect(menu).toBeVisible();
	await expect(search).toBeFocused();
	await page.getByText("RRFlow projects", { exact: true }).hover();
	await expect(menu).toBeHidden();
	await expect(search).toBeFocused();
	await page.keyboard.type("notes");
	await expect(search).toHaveValue("notes");
});

test("a chosen area's views leave the page it opened free, until the pointer comes back to it", async ({
	page,
}) => {
	const { profileA, profileB } = await createDiagnosticProfiles(page);
	await openDiagnosticWorkbench(page, profileA, profileB);
	const engine = page
		.getByRole("navigation", { name: "Project areas" })
		.getByRole("button", { name: "Engine", exact: true });
	const views = page.getByRole("menuitem", { name: /^One engine/ });

	// Chosen at once, before its views would have been shown.
	await engine.click();
	await page.waitForTimeout(SHOWN_AFTER);
	await expect(views).toBeHidden();
	await page.getByRole("tab", { name: "One engine", exact: true }).click({ timeout: 2000 });

	// Chosen from the sidebar while its views are shown.
	await engine.hover();
	await expect(views).toBeVisible();
	await engine.click();
	await expect(views).toBeHidden();
	await page.waitForTimeout(SHOWN_AFTER);
	await expect(views).toBeHidden();
});
