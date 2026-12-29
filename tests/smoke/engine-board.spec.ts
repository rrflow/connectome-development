import { expect, test } from "@playwright/test";
import { createDiagnosticProfiles, openDiagnosticWorkbench } from "./support/diagnostic";

// Renderer behavior only: the board says each part from what the engine reported.
test("the engine's parts are shown at work in plain words, and a part opens its own view", async ({
	page,
}) => {
	const { profileA, profileB } = await createDiagnosticProfiles(page);
	await openDiagnosticWorkbench(page, profileA, profileB);

	await page.getByRole("button", { name: "Engine", exact: true }).click();
	await page.getByRole("tab", { name: "One engine", exact: true }).click();

	const board = page.getByLabel("The engine's parts");
	for (const part of [
		"transactions",
		"log",
		"hot",
		"cold",
		"records",
		"queries",
		"text",
		"vectors",
		"compact",
		"metric-tree",
	])
		await expect(board.locator(`[data-engine-part="${part}"]`)).toBeVisible();
	await expect(page.locator("[data-engine-board-summary]")).toContainText("10 parts:");

	// A part the engine does not have is said to be missing, and opens nothing.
	const tree = board.locator('[data-engine-part="metric-tree"]');
	await expect(tree).toContainText("Not built yet");
	await expect(tree).toContainText("The engine has no M-tree.");
	await expect(tree.getByText("Open", { exact: true })).toHaveCount(0);

	// A part with nothing to work on says why.
	const vectors = board.locator('[data-engine-part="vectors"]');
	if (await vectors.getByText("Nothing to work on yet", { exact: true }).count())
		await expect(vectors).toContainText("it does not make them");

	if (process.env.BOARD_SHOT)
		await page.screenshot({ path: process.env.BOARD_SHOT, fullPage: true });

	await board.getByRole("button", { name: /^Hot store: / }).click();
	await expect(page.getByRole("tab", { name: "rrflowLSM", exact: true })).toHaveAttribute(
		"aria-selected",
		"true",
	);
});
