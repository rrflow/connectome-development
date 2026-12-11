import { expect, type Page, test } from "@playwright/test";
import { createDiagnosticProfiles, openDiagnosticWorkbench } from "./support/diagnostic";

async function openAccess(page: Page) {
	const { profileA, profileB } = await createDiagnosticProfiles(page);
	await openDiagnosticWorkbench(page, profileA, profileB);
	await page.getByRole("button", { name: "System", exact: true }).click();
	await page.getByRole("tab", { name: "Access", exact: true }).click();
	await expect(page).toHaveURL(/\/system\/access$/);
}

test("the Access view lists who may sign in and what each may do", async ({ page }) => {
	await openAccess(page);
	await expect(page.getByText("It never sends a key or a password")).toBeVisible();
	await expect(page.getByText("2 of 2")).toBeVisible();

	// Each principal says whether it can sign in and until when.
	const ada = page.getByRole("row", { name: /^ada / });
	await expect(ada).toContainText("Can sign in");
	await expect(ada).toContainText("team-lead");
	const bot = page.getByRole("row", { name: /^build-bot / });
	await expect(bot).toContainText("Disabled");
	await expect(bot).toContainText("No end date");

	// Choosing one shows its own grant and what its roles give, inherited ones too.
	await ada.click();
	await expect(page.getByText("What ada may do")).toBeVisible();
	await expect(page.getByRole("row", { name: /^session create / })).toContainText(
		"its own grant",
	);
	await expect(page.getByRole("row", { name: /^query index list / })).toContainText(
		"role team-lead",
	);
	const narrowed = page.getByRole("row", { name: /^query execute / });
	await expect(narrowed).toContainText('rows where team = "red"; fields name, team');
	await expect(narrowed).toContainText("role team-reader");

	// Roles and sign-in methods are listed as the engine holds them.
	await expect(page.getByRole("row", { name: /^team-lead team-reader / })).toBeVisible();
	await expect(page.getByRole("row", { name: /^ada@example.test / })).toContainText("ada");
	await expect(
		page.getByRole("row", { name: /^https:\/\/sign-in.example.test rrflow key-2026 / }),
	).toBeVisible();

	// A search that matches nobody says so; a role name finds who holds it.
	const search = page.getByRole("textbox", { name: "Search principals" });
	await search.fill("nobody");
	await expect(page.getByText("No principal matched.")).toBeVisible();
	await search.fill("team-lead");
	await expect(page.getByText("1 of 2")).toBeVisible();
});
