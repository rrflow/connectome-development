import { expect, test } from "@playwright/test";
import { createDiagnosticProfiles, openDiagnosticWorkbench } from "./support/diagnostic";

const BOUNDS = [
	100, 250, 500, 1_000, 2_500, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000,
	1_000_000, 5_000_000, 30_000_000, 120_000_000,
];

// Renderer behavior only. The engine's own tests prove the counts.
test("the engine's measurements are shown in plain words, copied and saved", async ({ page }) => {
	const { profileA, profileB } = await createDiagnosticProfiles(page);
	await openDiagnosticWorkbench(page, profileA, profileB);
	await page.evaluate((bounds) => {
		const bridge = (
			globalThis as unknown as {
				__TAURI_INTERNALS__: {
					invoke: (command: string, args: Record<string, any>) => Promise<unknown>;
				};
			}
		).__TAURI_INTERNALS__;
		const invoke = bridge.invoke;
		const histogram = (...micros: number[]) => {
			const counts = new Array(bounds.length + 1).fill(0);
			for (const value of micros) {
				const bucket = bounds.findIndex((bound) => value <= bound);
				counts[bucket === -1 ? bounds.length : bucket] += 1;
			}
			return {
				bounds_micros: bounds,
				counts,
				sum_micros: micros.reduce((sum, value) => sum + value, 0),
				max_micros: Math.max(0, ...micros),
			};
		};
		const copied: string[] = [];
		(globalThis as unknown as { __copied: string[] }).__copied = copied;
		Object.defineProperty(navigator, "clipboard", {
			configurable: true,
			value: { writeText: async (text: string) => void copied.push(text) },
		});
		bridge.invoke = async (command, args) => {
			if (command !== "rrd_metrics") return invoke(command, args);
			return {
				format_version: 1,
				instance_id: "diagnostic-profile-a",
				observed_at_unix_ms: 1_800_000_060_000,
				measured_since_unix_ms: 1_800_000_000_000,
				operations: [
					{
						operation: "memory-save",
						succeeded: 2,
						refused: 0,
						in_flight: 0,
						duration: histogram(18_000, 5_059_000),
					},
					{
						operation: "query-execute",
						succeeded: 2,
						refused: 2,
						in_flight: 1,
						duration: histogram(1_300_000, 51_369_400, 9_700_000, 20_000),
					},
				],
				writer_slot: {
					waiting: 2,
					held: true,
					admitted: 8,
					refused: 1,
					wait: histogram(200, 4_900_000),
					refused_wait: histogram(33_000_000),
					holders: [
						{ work: "InventoryPublish", held: histogram(19_900_000, 7_600_000) },
						{ work: "SaveMemory", held: histogram(5_000, 8_000) },
					],
				},
				process: { resident_bytes: 275_410_944, cpu_time_ms: 109_656 },
			};
		};
	}, BOUNDS);

	await page.getByRole("button", { name: "Developer", exact: true }).click();
	await page.getByRole("tab", { name: "Measurements", exact: true }).click();

	const out = page.getByRole("list", { name: "What stands out" });
	await expect(
		out.getByText("2 writes are waiting right now for the engine's one writer.", {
			exact: true,
		}),
	).toBeVisible();
	await expect(
		out.getByText("The slowest Query execute took 51 s.", { exact: true }),
	).toBeVisible();
	await expect(
		out.getByText("2 of 4 Query execute requests were refused.", { exact: true }),
	).toBeVisible();

	const time = page.getByRole("table", { name: "Where the time went" });
	const rows = time.getByRole("row");
	// The request that took the most time in all leads.
	await expect(rows.nth(1)).toContainText("Query execute");
	await expect(rows.nth(1)).toContainText("1 now");
	await expect(rows.nth(1)).toContainText("Slow");
	await expect(rows.nth(1)).toContainText("92%");
	await expect(rows.nth(2)).toContainText("Memory save");
	await expect(rows.nth(2)).toContainText("5.1 s");

	const writes = page.getByRole("table", { name: "Writes" });
	await expect(writes.getByRole("row").nth(1)).toContainText("Given their turn");
	await expect(writes.getByRole("row").nth(1)).toContainText("4.9 s");
	await expect(writes.getByRole("row").nth(2)).toContainText("33 s");
	await expect(page.getByText("263 MiB", { exact: true })).toBeVisible();
	const kept = page.getByRole("table", { name: "What kept the writer" }).getByRole("row");
	// The work that kept the writer longest in all leads, in words.
	await expect(kept.nth(1)).toContainText("Storing the list of the project's files");
	await expect(kept.nth(1)).toContainText("20 s");
	await expect(kept.nth(1)).toContainText("Long");
	await expect(kept.nth(2)).toContainText("Saving a memory");
	await expect(
		out.getByText(
			"Storing the list of the project's files kept the writer for 20 s at the longest; nothing else could be written meanwhile.",
			{ exact: true },
		),
	).toBeVisible();

	await page.getByRole("button", { name: "Copy as text", exact: true }).click();
	await expect(page.getByText("Measurements copied", { exact: true })).toBeVisible();
	const copied = await page.evaluate(
		() => (globalThis as unknown as { __copied: string[] }).__copied[0],
	);
	expect(copied).toContain("Requests answered: 6 (2 refused), 1 in flight");
	expect(copied).toContain("- A write waited 4.9 s for the writer before it could start.");
	expect(copied).toContain("Query execute | 4 | 2 |");

	// The window that asks where to save is the system's; the test stands in for it and keeps what is written.
	await page.evaluate(() => {
		const kept = { name: "", text: "" };
		(globalThis as unknown as { __saved: typeof kept }).__saved = kept;
		(globalThis as unknown as { showSaveFilePicker: unknown }).showSaveFilePicker =
			async (options: { suggestedName?: string }) => {
				kept.name = options.suggestedName ?? "";
				return {
					createWritable: async () => ({
						write: async (content: Blob) => {
							kept.text = await content.text();
						},
						close: async () => {},
						abort: async () => {},
					}),
				};
			};
	});
	await page.getByRole("button", { name: "Save to a file", exact: true }).click();
	await expect(page.getByText("Measurements saved", { exact: true })).toBeVisible();
	const { name, text } = await page.evaluate(
		() => (globalThis as unknown as { __saved: { name: string; text: string } }).__saved,
	);
	expect(name).toMatch(/^engine-measurements-\d{4}-\d{2}-\d{2}T\d{6}\.json$/);
	const saved = JSON.parse(text);
	expect(saved.format).toBe("connectome-engine-measurements-v1");
	expect(saved.measurements.operations).toHaveLength(2);
	expect(saved.stands_out).toContain("The slowest Query execute took 51 s.");
});
