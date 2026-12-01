import { expect, test } from "@playwright/test";
import { createDiagnosticProfiles, openDiagnosticWorkbench } from "./support/diagnostic";

test("the query lab sends typed variables and runs only what is selected", async ({ page }) => {
	const { profileA, profileB } = await createDiagnosticProfiles(page);
	await openDiagnosticWorkbench(page, profileA, profileB);
	await page.getByRole("button", { name: "Labs", exact: true }).click();
	await page.getByRole("tab", { name: "Query lab", exact: true }).click();
	const infer = page.getByRole("button", { name: "Infer variables from query", exact: true });
	await expect(infer).toBeVisible();
	const requests = () =>
		page.evaluate(() =>
			(
				window as unknown as { __diagnosticCaptureTest: { queryRequests: () => unknown[] } }
			).__diagnosticCaptureTest.queryRequests(),
		);
	const sent = (await requests()).length;
	// A new console opens with the starter scripts; this test writes its own query.
	await expect(page.locator("#tabs").getByText("rrflowQL basics", { exact: true })).toBeVisible();
	await page.getByRole("button", { name: "New query", exact: true }).click();
	const editor = page.locator(".cm-content").first();
	const text = "FROM record:document AT VALID $at KNOWN $cursor PROJECT * LIMIT 5";
	await editor.click();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.insertText(text);

	// Inferring lists the query's parameters once each and opens the pane.
	await infer.click();
	const variables = page.locator(".cm-content").nth(1);
	await expect(variables).toContainText('"at": null');
	await expect(variables).toContainText('"cursor": null');
	await expect(page.getByText("2 sent with each run", { exact: true })).toBeVisible();

	// Text that is not an object is never sent, and nothing runs.
	await variables.click();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.insertText("[1]");
	await expect(page.getByText("Not sent: cannot be read", { exact: true })).toBeVisible();
	await expect(page.getByText(/The variables cannot be read, so nothing will run/)).toBeVisible();
	const run = page.getByRole("button", { name: "Run query", exact: true }).first();
	await run.click();
	await expect(page.getByText("The variables cannot be read, so nothing was run")).toBeVisible();
	expect((await requests()).length).toBe(sent);

	// Values are typed as the contract types them; a query is sent the ones it names.
	await variables.click();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.insertText(
		'{"at": 5, "cursor": {"type": "unsigned", "value": 7}, "shift": -2}',
	);
	await expect(page.getByText("3 sent with each run", { exact: true })).toBeVisible();
	await editor.click();
	await page.keyboard.press("ControlOrMeta+Enter");
	await expect.poll(async () => (await requests()).length).toBe(sent + 1);
	expect((await requests()).at(-1)).toEqual({
		query: text,
		parameters: {
			at: { type: "unsigned", value: 5 },
			cursor: { type: "unsigned", value: 7 },
		},
	});
	await expect(page.locator(".cm-content").nth(2)).toContainText("-------- Query 1 (1 row,");

	// Selecting the query relabels Run, warns, and only the selection is sent.
	await editor.click();
	await page.keyboard.press("ControlOrMeta+e");
	const selection = page.getByRole("button", { name: "Run selection", exact: true }).first();
	await expect(selection).toBeVisible();
	await expect(page.getByText("Only the highlighted selection will execute")).toBeVisible();
	await selection.click();
	await expect.poll(async () => (await requests()).length).toBe(sent + 2);
	expect(((await requests()).at(-1) as { query: string }).query).toBe(text);

	// Formatting changes whitespace only: one clause per line.
	await page.getByRole("button", { name: "Format selection", exact: true }).click();
	await expect(editor.locator(".cm-line")).toHaveCount(4);

	// What the tokenizer would refuse is marked before the query is run.
	await editor.click();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.insertText('FROM record:document WHERE note = "open');
	await expect(page.locator(".cm-lintRange-error")).toBeVisible();
});
