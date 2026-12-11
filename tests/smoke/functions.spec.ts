import { expect, type Page, test } from "@playwright/test";
import { createDiagnosticProfiles, openDiagnosticWorkbench } from "./support/diagnostic";

interface Capture {
	functionRequests: () => { command: string; request: Record<string, any> }[];
}

const capture = <T>(page: Page, read: (test: Capture) => T) =>
	page.evaluate((source) => {
		const test = (window as unknown as { __diagnosticCaptureTest: Capture })
			.__diagnosticCaptureTest;
		return new Function("test", `return (${source})(test)`)(test);
	}, read.toString()) as Promise<T>;

async function openFunctions(page: Page) {
	const { profileA, profileB } = await createDiagnosticProfiles(page);
	await openDiagnosticWorkbench(page, profileA, profileB);
	await page.getByRole("button", { name: "Labs", exact: true }).click();
	await page.getByRole("tab", { name: "Functions", exact: true }).click();
	await expect(page).toHaveURL(/\/workbench\/functions$/);
}

/** Replaces what a code editor holds with `text`. */
async function type(page: Page, testId: string, text: string) {
	const editor = page.getByTestId(testId).locator(".cm-content");
	await editor.click();
	await page.keyboard.press("ControlOrMeta+A");
	await page.keyboard.insertText(text);
}

test("the Functions view lists the engine's functions and runs one", async ({ page }) => {
	await openFunctions(page);
	await expect(page.getByTestId("function-count")).toHaveText("1");
	await expect(page.getByText("Catalogue revision 1.")).toBeVisible();

	// A search that matches nothing says so; clearing it brings the function back.
	const search = page.getByRole("textbox", { name: "Search functions" });
	await search.fill("nothing");
	await expect(page.getByText("No function has that name.")).toBeVisible();
	await search.fill("");
	await page.getByText("allow-claim", { exact: true }).click();

	// A function a transaction binding pins is shown and cannot be changed here.
	await expect(page.getByTestId("function-name")).toHaveText("allow-claim");
	await expect(page.getByTestId("function-source")).toContainText("() => true");
	await expect(page.getByText("A transaction binding pins this function")).toBeVisible();
	await expect(page.getByRole("button", { name: "Save changes" })).toHaveCount(0);
	await expect(page.getByRole("button", { name: "Remove", exact: true })).toBeDisabled();

	// It runs on the input typed, and the engine's answer and cost are shown.
	await type(page, "function-input", '{"claim": 7}');
	await page.getByRole("button", { name: "Run", exact: true }).click();
	await expect(page.getByTestId("function-output")).toContainText('"ran": "allow-claim"');
	await expect(page.getByTestId("function-output")).toContainText("Catalogue revision 1.");
	expect(await capture(page, (test) => test.functionRequests())).toEqual([
		{ command: "rrd_function_run", request: { id: "allow-claim", input: { claim: 7 } } },
	]);

	// An input that is not JSON is not sent.
	await type(page, "function-input", "{claim: 7}");
	await expect(page.getByText(/The input cannot be read/)).toBeVisible();
	await expect(page.getByRole("button", { name: "Run", exact: true })).toBeDisabled();
});

test("a function is written, changed, copied and removed as catalogue revisions", async ({
	page,
}) => {
	await openFunctions(page);

	// A name outside the engine's rule cannot be created.
	await page.getByRole("button", { name: "New function" }).click();
	const name = page.getByRole("textbox", { name: "Name" });
	await name.fill("Double Score");
	await expect(page.getByText(/Lowercase letters and digits/)).toBeVisible();
	await expect(page.getByRole("button", { name: "Create", exact: true })).toBeDisabled();
	await name.fill("allow-claim");
	await expect(page.getByText("A function already has this name")).toBeVisible();
	await name.fill("double");
	await page.getByRole("button", { name: "Create", exact: true }).click();

	// The new function is a draft until it is saved.
	await expect(page.getByTestId("function-name")).toContainText("double");
	await expect(page.getByText("not saved")).toBeVisible();
	await expect(page.getByTestId("function-count")).toHaveText("1");
	await type(page, "function-source", "(input) => input.n * 2");
	await type(page, "function-output-shape", '{"shape": "integer"}');
	await page.getByRole("button", { name: "Save function" }).click();
	await expect(page.getByTestId("function-count")).toHaveText("2");
	await expect(page.getByText("Catalogue revision 2.")).toBeVisible();
	await expect(page.getByText("not saved")).toHaveCount(0);
	const saved = (await capture(page, (test) => test.functionRequests()))[0];
	expect(saved.command).toBe("rrd_function_save");
	expect(saved.request).toMatchObject({
		expected_revision: 1,
		id: "double",
		source: "(input) => input.n * 2",
		input_shape: { shape: "canonical_value_v1" },
		output_shape: { shape: "integer" },
	});

	// A shape that cannot be read blocks the save and says why.
	await type(page, "function-output-shape", '{"kind": "integer"}');
	await expect(page.getByText('A shape names its kind in "shape"')).toBeVisible();
	await expect(page.getByText("A shape cannot be read")).toBeVisible();
	await expect(page.getByRole("button", { name: "Save changes" })).toBeDisabled();
	// Revert brings back what the engine holds.
	await page.getByRole("button", { name: "Revert" }).click();
	await expect(page.getByTestId("function-output-shape")).toContainText('"integer"');

	// The engine's refusal is shown in its words, and nothing is lost.
	await type(page, "function-source", "refuse me");
	await page.getByRole("button", { name: "Save changes" }).click();
	await expect(page.getByText("The engine did not accept this function")).toBeVisible();
	await expect(page.getByText(/bad source/)).toBeVisible();
	await expect(page.getByTestId("function-count")).toHaveText("2");

	// A copy gets a free name and is saved as the next revision.
	await page.getByRole("button", { name: "Revert" }).click();
	await page.getByRole("button", { name: "Duplicate" }).click();
	await expect(page.getByTestId("function-name")).toContainText("double-copy");
	await page.getByRole("button", { name: "Save function" }).click();
	await expect(page.getByTestId("function-count")).toHaveText("3");
	await expect(page.getByText("Catalogue revision 3.")).toBeVisible();

	// Removing asks first, then names the revision it read.
	await page.getByRole("button", { name: "Remove", exact: true }).click();
	await expect(page.getByText("Remove double-copy?")).toBeVisible();
	await page.getByRole("dialog").getByRole("button", { name: "Remove", exact: true }).click();
	await expect(page.getByTestId("function-count")).toHaveText("2");
	await expect(page.getByText("Catalogue revision 4.")).toBeVisible();
	const requests = await capture(page, (test) => test.functionRequests());
	expect(requests.at(-1)).toEqual({
		command: "rrd_function_remove",
		request: { expected_revision: 3, id: "double-copy" },
	});
});
