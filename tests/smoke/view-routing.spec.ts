import { expect, test } from "@playwright/test";
import { createDiagnosticProfiles } from "./support/diagnostic";

test("the window title names the open view and project, and the palette opens any view", async ({
	page,
}) => {
	const { profileA } = await createDiagnosticProfiles(page);
	await expect(page).toHaveTitle("Graph - Diagnostic Profile A - Connectome");

	await page.keyboard.press("ControlOrMeta+k");
	await page.getByPlaceholder("What would you like to do?").fill("Open Knowledge: Schema");
	await page.getByText("Open Knowledge: Schema", { exact: true }).click();

	await expect(page).toHaveURL(new RegExp(`${profileA}/knowledge/models`));
	await expect(page).toHaveTitle("Schema - Diagnostic Profile A - Connectome");
});
