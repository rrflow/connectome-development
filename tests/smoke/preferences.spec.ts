import { expect, type Page, test } from "@playwright/test";

const openPreferences = async (page: Page) => {
	await page.getByRole("button", { name: "Settings", exact: true }).click();
	await page.getByRole("textbox", { name: "Theme", exact: true }).waitFor();
};

test("a preference is kept, a number stays in its range, and a search finds one", async ({
	page,
}) => {
	await page.goto("/overview");
	await openPreferences(page);

	// Each field is named for its preference.
	const confirms = page.getByRole("checkbox", { name: "Enter to confirm", exact: true });
	await expect(confirms).not.toBeChecked();
	await confirms.click();
	await expect(confirms).toBeChecked();

	const kept = page.getByRole("textbox", { name: "Calls kept", exact: true });
	await expect(kept).toHaveValue("300");
	await kept.fill("");
	await kept.fill("999999");
	await kept.blur();
	await expect(kept).toHaveValue("10000");

	const orientation = page.getByRole("textbox", { name: "Orientation", exact: true });
	await orientation.click();
	await page.getByRole("option", { name: "Horizontal", exact: true }).click();
	await expect(orientation).toHaveValue("Horizontal");

	// A browser has no window of its own to pin.
	await expect(page.getByRole("checkbox", { name: "Always on top", exact: true })).toHaveCount(0);

	// What was saved is what the next visit reads.
	await page.waitForTimeout(600);
	await page.reload();
	await openPreferences(page);
	await expect(confirms).toBeChecked();
	await expect(kept).toHaveValue("10000");
	await expect(orientation).toHaveValue("Horizontal");

	await page.getByPlaceholder("Search preferences").fill("calls kept");
	await expect(kept).toBeVisible();
	await expect(orientation).toHaveCount(0);
});

test("a saved configuration that is partly unreadable loses only that part, and is kept", async ({
	page,
}) => {
	await page.goto("/overview");
	await expect(page.getByText("RRFlow projects", { exact: true })).toBeVisible();
	const store = <T>(act: string) =>
		page.evaluate(
			(source) =>
				new Promise((resolve, reject) => {
					const opening = indexedDB.open("Connectome", 1);
					opening.onerror = () => reject(opening.error);
					opening.onupgradeneeded = () => opening.result.createObjectStore("store");
					opening.onsuccess = () => {
						const entries = opening.result
							.transaction("store", "readwrite")
							.objectStore("store");
						const asked = new Function("entries", `return ${source}`)(entries);
						asked.onsuccess = () => {
							opening.result.close();
							resolve(asked.result);
						};
					};
				}),
			act,
		) as Promise<T>;
	const saved = {
		configVersion: 3,
		settings: { appearance: { windowScale: "big", colorScheme: "dark" } },
		connections: [
			{ id: "atlas", name: "Atlas", endpoint: { protocol: "http", host: "localhost:9" } },
			{ name: "Without an id" },
		],
	};
	// Once the window's own first save is done, so it does not come after this one.
	await page.waitForTimeout(600);
	await page.goto("about:blank");
	await page.goto("/favicon.ico");
	await store(`entries.put(${JSON.stringify(saved)}, "Connectome:config")`);

	await page.goto("/overview");
	await expect(page.getByText("Atlas", { exact: true })).toBeVisible();
	await expect(page.getByText("Without an id", { exact: true })).toHaveCount(0);
	await expect(page.getByText("Some of what was saved could not be read")).toBeVisible();
	await page.getByText("Show what went wrong", { exact: true }).click();
	await expect(page.getByText(/windowScale must be a number/).first()).toBeVisible();
	const keys = await store<string[]>("entries.getAllKeys()");
	const aside = keys.find((key) => key.startsWith("Connectome:config:unread-"));
	expect(aside).toBeDefined();
	expect(await store(`entries.get("${aside}")`)).toEqual(saved);
});
