import { expect, type Page, test } from "@playwright/test";
import { createDiagnosticProfiles, openDiagnosticWorkbench } from "./support/diagnostic";

interface Capture {
	programRequests: () => string[];
}

const programs = (page: Page) =>
	page.evaluate(() =>
		(
			window as unknown as { __diagnosticCaptureTest: Capture }
		).__diagnosticCaptureTest.programRequests(),
	);

async function openParameters(page: Page) {
	const { profileA, profileB } = await createDiagnosticProfiles(page);
	await openDiagnosticWorkbench(page, profileA, profileB);
	await page.getByRole("button", { name: "Labs", exact: true }).click();
	await page.getByRole("tab", { name: "Parameters", exact: true }).click();
	await expect(page).toHaveURL(/\/workbench\/parameters$/);
}

test("the Parameters view lists the stored parameters and changes one", async ({ page }) => {
	await openParameters(page);
	await expect(page.getByTestId("parameter-count")).toHaveText("1");

	// A search that matches nothing says so; one on the description finds it.
	const search = page.getByRole("textbox", { name: "Search parameters" });
	await search.fill("nothing");
	await expect(page.getByText("No parameter matches that.")).toBeVisible();
	await search.fill("vat");
	await page.getByText("$tax_rate", { exact: true }).click();
	await expect(page.getByTestId("parameter-name")).toHaveText("$tax_rate");
	const value = page.getByRole("textbox", { name: "Value" });
	await expect(value).toHaveValue("0.2");
	await expect(page.getByRole("textbox", { name: "Description" })).toHaveValue(
		"VAT, as a fraction",
	);
	// Nothing is changed yet, so there is nothing to save or revert.
	await expect(page.getByRole("button", { name: "Save changes" })).toBeDisabled();
	await expect(page.getByRole("button", { name: "Revert" })).toBeDisabled();

	// What would break the statement is caught before anything is sent.
	await value.fill("0.25; DROP PARAM tax_rate");
	await expect(page.getByText("A ; ends a statement.", { exact: false })).toBeVisible();
	await expect(page.getByRole("button", { name: "Check" })).toBeDisabled();
	// What is not a value is the engine's to refuse, in its words.
	await value.fill("north");
	await page.getByRole("button", { name: "Check" }).click();
	await expect(page.getByText('expected a value, found "north"', { exact: false })).toBeVisible();

	// A check writes nothing; a save does, and the list shows the new value.
	await value.fill("0.25");
	await page.getByRole("button", { name: "Check" }).click();
	await expect(page.getByText("The engine reads this statement")).toBeVisible();
	await expect(page.getByText("Nothing was written.", { exact: false })).toBeVisible();
	await page.getByRole("button", { name: "Save changes" }).click();
	await expect(page.getByText("Saved", { exact: true })).toBeVisible();
	await expect(page.getByRole("button", { name: "Save changes" })).toBeDisabled();
	expect((await programs(page)).slice(-3)).toEqual([
		'BEGIN; PARAM tax_rate VALUE north DESCRIPTION "VAT, as a fraction"; CANCEL;',
		'BEGIN; PARAM tax_rate VALUE 0.25 DESCRIPTION "VAT, as a fraction"; CANCEL;',
		'BEGIN; PARAM tax_rate VALUE 0.25 DESCRIPTION "VAT, as a fraction"; COMMIT;',
	]);

	// Revert brings back what the engine holds.
	await value.fill("0.5");
	await page.getByRole("button", { name: "Revert" }).click();
	await expect(value).toHaveValue("0.25");
});

test("a parameter is made, duplicated and removed", async ({ page }) => {
	await openParameters(page);
	await page.getByRole("button", { name: "New parameter" }).click();
	const name = page.getByRole("textbox", { name: "Name" });
	// The name is what a query writes after $.
	await name.fill("bad-name");
	await expect(page.getByText("Use letters, digits and _ only", { exact: false })).toBeVisible();
	await expect(page.getByRole("button", { name: "Create" })).toBeDisabled();
	await name.fill("tax_rate");
	await expect(page.getByText("A parameter already has that name.")).toBeVisible();
	await name.fill("regions");
	await page.getByRole("button", { name: "Create" }).click();
	await expect(page.getByTestId("parameter-name")).toHaveText("$regions");
	await expect(page.getByText("not saved yet")).toBeVisible();

	await page.getByRole("textbox", { name: "Value" }).fill('("north", "south")');
	await page.getByRole("textbox", { name: "Description" }).fill('Where we sell; "home" first');
	await page.getByRole("button", { name: "Save", exact: true }).click();
	await expect(page.getByTestId("parameter-count")).toHaveText("2");
	await expect(page.getByText("list", { exact: true })).toBeVisible();
	expect((await programs(page)).at(-1)).toBe(
		'BEGIN; PARAM regions VALUE ("north", "south") DESCRIPTION "Where we sell; \\"home\\" first"; COMMIT;',
	);

	// A copy starts from the same value under a free name.
	await page.getByRole("button", { name: "Duplicate" }).click();
	await expect(page.getByRole("textbox", { name: "Name" })).toHaveValue("regions_copy");
	await page.getByRole("button", { name: "Create" }).click();
	await expect(page.getByRole("textbox", { name: "Value" })).toHaveValue('("north", "south")');
	await page.getByRole("button", { name: "Save", exact: true }).click();
	await expect(page.getByTestId("parameter-count")).toHaveText("3");

	// Removing asks first, and says what a query will then meet.
	await page.locator("#root").getByRole("button", { name: "Remove", exact: true }).click();
	await expect(page.getByText("Remove $regions_copy?", { exact: false })).toBeVisible();
	await page.getByRole("button", { name: "Keep it" }).click();
	await expect(page.getByTestId("parameter-count")).toHaveText("3");
	await page.locator("#root").getByRole("button", { name: "Remove", exact: true }).click();
	await page.getByRole("dialog").getByRole("button", { name: "Remove", exact: true }).click();
	await expect(page.getByTestId("parameter-count")).toHaveText("2");
	await expect(page.getByText("Choose a parameter, or make a new one.")).toBeVisible();
	expect((await programs(page)).at(-1)).toBe("BEGIN; DROP PARAM regions_copy; COMMIT;");
});

test("the Query lab offers a stored parameter's name after $", async ({ page }) => {
	const { profileA, profileB } = await createDiagnosticProfiles(page);
	await openDiagnosticWorkbench(page, profileA, profileB);
	await page.getByRole("button", { name: "Labs", exact: true }).click();
	await page.getByRole("tab", { name: "Query lab", exact: true }).click();
	await page.getByRole("button", { name: "New query", exact: true }).click();
	const editor = page.locator(".cm-content").first();
	await editor.click();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.insertText("FROM record:document AT VALID ");
	// The pane holds no variable; the name comes from the engine's schema.
	await page.keyboard.type("$ta");
	await expect(page.locator(".cm-tooltip-autocomplete")).toContainText("$tax_rate");
});
