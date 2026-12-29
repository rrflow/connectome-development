import { mkdirSync } from "node:fs";
import { test } from "@playwright/test";
import { createDiagnosticProfiles } from "./support/diagnostic";

// Captures every view of an open project, one image for each tab of each area, on the same
// made-up engine the smoke tests use, with the clock held still. It runs only when asked:
//
//   CAPTURE_OUT=<folder> pnpm exec playwright test tests/smoke/every-view.capture.spec.ts
//
// Run it on the code before a structural change and on the code after, then compare the two
// folders with tests/visual/compare.mjs. A change that only moves code leaves every image the same.
const OUT = process.env.CAPTURE_OUT ?? "";
const slug = (name: string) =>
	name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "");

test("capture every view", async ({ page }) => {
	test.skip(!OUT, "set CAPTURE_OUT to a folder to capture every view");
	test.setTimeout(900_000);
	mkdirSync(OUT, { recursive: true });
	await page.clock.setFixedTime(new Date("2026-12-28T12:00:00Z"));
	await page.setViewportSize({ width: 1440, height: 1100 });
	await createDiagnosticProfiles(page);
	await page.addStyleTag({
		content:
			"*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}",
	});
	const navigation = page.getByRole("navigation", { name: "Project areas" });
	const names = (
		await navigation
			.getByRole("button")
			.evaluateAll((buttons) =>
				buttons.map(
					(button) => button.getAttribute("aria-label") ?? button.textContent ?? "",
				),
			)
	).filter(
		(name) => name && !["Projects", "Workbench"].includes(name) && !/hidden area/.test(name),
	);
	const listed: string[] = [];
	for (const area of names) {
		await navigation.getByRole("button", { name: area, exact: true }).click();
		await page.waitForTimeout(500);
		const tabs = page.getByRole("tab");
		const count = await tabs.count();
		for (let index = 0; index < Math.max(count, 1); index++) {
			let tab = "view";
			if (count > 0) {
				// By position: a tab's text can carry a live count, which a name would not match.
				tab = ((await tabs.nth(index).textContent()) ?? "").replace(/[0-9]+$/, "").trim();
				await tabs.nth(index).click({ timeout: 10_000 });
			}
			await page.waitForLoadState("networkidle", { timeout: 4000 }).catch(() => {});
			await page.waitForTimeout(900);
			const file = `${slug(area)}--${String(index).padStart(2, "0")}-${slug(tab)}.png`;
			await page.screenshot({ path: `${OUT}/${file}`, fullPage: true });
			listed.push(file);
		}
	}
	console.log(`captured ${listed.length}: ${listed.join(" ")}`);
});
