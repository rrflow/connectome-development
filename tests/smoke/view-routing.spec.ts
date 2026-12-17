import { expect, test } from "@playwright/test";
import { createDiagnosticProfiles, openDiagnosticWorkbench } from "./support/diagnostic";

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

	// A project's own address is its Home, and the sidebar says so.
	const areas = page.getByRole("navigation", { name: "Project areas" });
	const home = areas.getByRole("button", { name: "Home", exact: true });
	await expect(areas.getByRole("button", { name: "Knowledge", exact: true })).toHaveAttribute(
		"aria-current",
		"page",
	);
	await expect(home).not.toHaveAttribute("aria-current", "page");
	await page.goto(profileA);
	await expect(home).toHaveAttribute("aria-current", "page");
});

test("a graph's hint never runs under its buttons, however narrow the window", async ({ page }) => {
	const { profileA, profileB } = await createDiagnosticProfiles(page);
	await openDiagnosticWorkbench(page, profileA, profileB);
	await page.getByRole("button", { name: "Knowledge", exact: true }).click();
	await page.getByRole("tab", { name: "Graph", exact: true }).click();
	for (const width of [1440, 1100, 900]) {
		await page.setViewportSize({ width, height: 900 });
		const hint = page.getByTestId("graph-hint");
		const zoom = page.getByRole("button", { name: "Zoom in", exact: true });
		await expect(hint).toBeVisible();
		const words = await hint.boundingBox();
		const buttons = await zoom.boundingBox();
		if (!words || !buttons) throw new Error("the graph's header is not drawn");
		expect(words.x + words.width, `at ${width}`).toBeLessThanOrEqual(buttons.x);
	}
});

test("a graph is drawn over all of its panel when only the panel changes", async ({ page }) => {
	const { profileA, profileB } = await createDiagnosticProfiles(page);
	await openDiagnosticWorkbench(page, profileA, profileB);
	await page.getByRole("button", { name: "Knowledge", exact: true }).click();
	await page.getByRole("tab", { name: "Graph", exact: true }).click();
	const drawing = page.locator("canvas.sigma-nodes");
	await expect(drawing).toBeVisible();
	// As a panel that has not been given its room yet, then is.
	const widths = (width: string) =>
		drawing.evaluate(async (canvas, width) => {
			const panel = canvas.parentElement as HTMLElement;
			panel.style.width = width;
			await new Promise((resolve) => setTimeout(resolve, 300));
			return { panel: panel.offsetWidth, drawn: (canvas as HTMLElement).offsetWidth };
		}, width);
	const narrow = await widths("40px");
	expect(narrow.drawn).toBe(narrow.panel);
	const whole = await widths("");
	expect(whole.panel).toBeGreaterThan(300);
	expect(whole.drawn).toBe(whole.panel);
});
