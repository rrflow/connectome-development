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
	await page.getByRole("button", { name: "Query", exact: true }).click();
	await page.getByRole("tab", { name: "Functions", exact: true }).click();
	await expect(page).toHaveURL(/\/query\/functions$/);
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

	// It decides about a kind of write, says so, and can be changed all the same.
	await expect(page.getByTestId("function-name")).toHaveText("allow-claim");
	await expect(page.getByTestId("function-source")).toContainText("() => true");
	await expect(page.getByTestId("write-function")).toContainText(
		"When a claim is made, it decides whether that may happen.",
	);
	await expect(page.getByRole("button", { name: "Save changes" })).toBeDisabled();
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
	await page.getByRole("textbox", { name: "What it is for" }).fill("Doubles a number.");
	await page.getByRole("textbox", { name: "Output shape", exact: true }).click();
	await page.getByRole("option", { name: "Whole number", exact: true }).click();
	await page.getByRole("button", { name: "Save function" }).click();
	await expect(page.getByTestId("function-count")).toHaveText("2");
	await expect(page.getByText("Catalogue revision 2.")).toBeVisible();
	await expect(page.getByText("not saved")).toHaveCount(0);
	const saved = (await capture(page, (test) => test.functionRequests()))[0];
	expect(saved.command).toBe("rrd_function_save");
	expect(saved.request).toMatchObject({
		expected_revision: 1,
		id: "double",
		description: "Doubles a number.",
		source: "(input) => input.n * 2",
		input_shape: { shape: "canonical_value_v1" },
		output_shape: { shape: "integer" },
	});

	// A shape that cannot be read blocks the save and says why.
	await page.getByTestId("function-output-shape").getByText("JSON", { exact: true }).click();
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

test("a function's input is chosen value by value, and its source is laid out", async ({
	page,
}) => {
	await openFunctions(page);
	await page.getByText("allow-claim", { exact: true }).click();
	const input = page.getByTestId("function-input-shape");
	await input.getByRole("textbox", { name: "Input shape", exact: true }).click();
	await page.getByRole("option", { name: "Object with named values" }).click();
	await input.getByRole("button", { name: "Add a value" }).click();
	const name = input.getByRole("textbox", { name: "Value name" });
	await name.fill("title");
	await name.blur();
	await input.getByRole("button", { name: "Add a value" }).click();
	await expect(input.getByTestId("shape-property")).toHaveCount(2);
	await input.getByRole("textbox", { name: "What value is", exact: true }).click();
	await page.getByRole("option", { name: "True or false" }).click();

	await type(page, "function-source", "(input)=>{return true}");
	await page.getByRole("button", { name: "Format" }).click();
	await expect(page.getByTestId("function-source")).toContainText("return true;");
	await type(page, "function-source", "(input) => {");
	await page.getByRole("button", { name: "Format" }).click();
	await expect(page.getByText(/It was left as it is/)).toBeVisible();
	await type(page, "function-source", "(input) => true");

	await page.getByRole("button", { name: "Save changes" }).click();
	await expect(page.getByText("Catalogue revision 2.")).toBeVisible();
	const [saved] = await capture(page, (test) => test.functionRequests());
	expect(saved.request.input_shape).toEqual({
		shape: "object",
		properties: { title: { shape: "string", max_bytes: 1024 }, value: { shape: "boolean" } },
		required: ["title", "value"],
		allow_additional_properties: false,
	});
});

test("a function is run on writes from its own view, changed, and stopped", async ({ page }) => {
	await openFunctions(page);
	await page.getByText("allow-claim", { exact: true }).click();
	await page.getByRole("button", { name: "Run a function on writes" }).click();
	const dialog = page.getByRole("dialog", { name: "Run a function on writes" });
	await dialog.getByRole("textbox", { name: "When", exact: true }).click();
	await page.getByRole("option", { name: "anything is ended or removed" }).click();
	await expect(dialog.getByRole("textbox", { name: "To the table", exact: true })).toHaveCount(0);
	await dialog.getByRole("textbox", { name: "When", exact: true }).click();
	await page.getByRole("option", { name: "a record is written" }).click();
	await expect(dialog.getByRole("textbox", { name: "To the table", exact: true })).toBeVisible();

	// An answer written as an event needs somewhere to go.
	await dialog.getByRole("radio", { name: /Adds an event/ }).check();
	await expect(dialog.getByText("Choose the table its events are written to.")).toBeVisible();
	await expect(dialog.getByRole("button", { name: "Run it on writes" })).toBeDisabled();
	await dialog.getByRole("radio", { name: /Decides/ }).check();
	await dialog.getByRole("button", { name: "Run it on writes" }).click();
	await expect(dialog).toBeHidden();
	await expect(page.getByTestId("write-function")).toHaveCount(2);
	const requests = () => capture(page, (test) => test.functionRequests());
	expect((await requests()).at(-1)).toEqual({
		command: "rrd_function_bind",
		request: {
			expected_revision: 1,
			id: "allow-claim-on-put_record",
			function_id: "allow-claim",
			mutation: "put_record",
			kind: null,
			event: null,
		},
	});

	// Stopping it asks first, and the function stays.
	const row = page.getByTestId("write-function").filter({ hasText: "a claim is made" });
	await row.getByRole("button", { name: "Stop running it" }).click();
	const question = page.getByRole("dialog", { name: "Stop running allow-claim here?" });
	await question.getByRole("button", { name: "Stop running it" }).click();
	await expect(page.getByTestId("write-function")).toHaveCount(1);
	expect((await requests()).at(-1)).toEqual({
		command: "rrd_function_unbind",
		request: { expected_revision: 2, id: "claim-policy" },
	});
	await expect(page.getByTestId("function-count")).toHaveText("1");
});

test("a table in the designer shows and sets the functions its writes run", async ({ page }) => {
	const { profileA, profileB } = await createDiagnosticProfiles(page);
	await openDiagnosticWorkbench(page, profileA, profileB);
	await page.getByRole("button", { name: "Knowledge", exact: true }).click();
	await page.getByRole("tab", { name: "Schema", exact: true }).click();
	await page.getByRole("tab", { name: "Design tables" }).click();
	await page
		.getByRole("row", { name: /^document/ })
		.getByRole("button", { name: "Edit" })
		.click();
	await page.getByRole("button", { name: "Functions that run when it is written to" }).click();
	await expect(page.getByText("No function runs when this table is written to.")).toBeVisible();

	// The table and its kind of write are the table's own; only the function is chosen.
	await page.getByRole("button", { name: "Run a function on writes" }).click();
	const dialog = page.getByRole("dialog", { name: "Run a function on writes" });
	await expect(dialog.getByText("When a record is written to document")).toBeVisible();
	await expect(dialog.getByText("Choose the function to run.")).toBeVisible();
	await dialog.getByRole("textbox", { name: "Run the function" }).click();
	await page.getByRole("option", { name: "allow-claim" }).click();
	await dialog.getByRole("button", { name: "Run it on writes" }).click();
	await expect(dialog).toBeHidden();
	await expect(page.getByTestId("write-function")).toContainText(
		"When a record is written to document, allow-claim runs: it decides",
	);
	expect((await capture(page, (test) => test.functionRequests())).at(-1)?.request).toMatchObject({
		id: "allow-claim-on-document",
		mutation: "put_record",
		kind: "document",
	});
});
