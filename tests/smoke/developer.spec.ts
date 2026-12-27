import { expect, test } from "@playwright/test";
import { createDiagnosticProfiles, openDiagnosticWorkbench } from "./support/diagnostic";

// Renderer behavior only. The engine's own tests prove the switch and the read.
test("a developer feature is turned on in the engine and its view then shows the branches", async ({
	page,
}) => {
	const { profileA, profileB } = await createDiagnosticProfiles(page);
	await openDiagnosticWorkbench(page, profileA, profileB);
	await page.evaluate(() => {
		const bridge = (
			globalThis as unknown as {
				__TAURI_INTERNALS__: {
					invoke: (command: string, args: Record<string, any>) => Promise<unknown>;
				};
			}
		).__TAURI_INTERNALS__;
		const invoke = bridge.invoke;
		const commit = (letter: string) => letter.repeat(40);
		const feature = {
			feature: "project-branches",
			summary: "Read the loaded project's Git branches, current branch and worktrees",
			phase: "experimental",
			enabled: false,
			enabled_by_default: false,
			revision: 0,
			changed_at_unix_ms: null as number | null,
			changed_by: null as string | null,
			uses_since_start: 0,
			refused_since_start: 0,
			last_used_at_unix_ms: null as number | null,
		};
		bridge.invoke = async (command, args) => {
			if (command === "rrd_developer_features")
				return { scope: "instance:diagnostic-profile-a", features: [{ ...feature }] };
			if (command === "rrd_developer_feature_set") {
				if (args.request.expected_revision !== feature.revision)
					throw new Error("Conflict: developer feature project-branches changed");
				feature.enabled = args.request.enabled;
				feature.revision += 7;
				feature.changed_at_unix_ms = 1_800_000_000_000;
				feature.changed_by = "local-operator";
				return { feature: { ...feature }, changed: true };
			}
			if (command === "rrd_project_branches") {
				if (!feature.enabled) {
					feature.refused_since_start += 1;
					throw new Error("Conflict: developer feature project-branches is off");
				}
				feature.uses_since_start += 1;
				feature.last_used_at_unix_ms = 1_800_000_000_500;
				return {
					scope: "instance:diagnostic-profile-a",
					repository: true,
					head: { branch: "main", commit: commit("b") },
					branches: [
						{
							name: "main",
							commit: commit("b"),
							current: true,
							upstream: "development/main",
							at_upstream: true,
						},
						{
							name: "repo/memories",
							commit: commit("c"),
							current: false,
							upstream: "development/repo/memories",
							at_upstream: false,
						},
						{ name: "scratch", commit: commit("a"), current: false },
					],
					remote_branches: [{ remote: "development", name: "main", commit: commit("b") }],
					worktrees: [{ name: "side", branch: "repo/memories", commit: commit("c") }],
					truncated: false,
					read_at_unix_ms: 1_800_000_000_500,
				};
			}
			return invoke(command, args);
		};
	});

	await page.getByRole("button", { name: "Developer", exact: true }).click();
	await page.getByRole("tab", { name: "Branches", exact: true }).click();
	await expect(page.getByText("This feature is off", { exact: true })).toBeVisible();
	await expect(page.getByRole("table", { name: "Local branches" })).toHaveCount(0);

	await page.getByRole("tab", { name: "Features", exact: true }).click();
	const features = page.getByRole("table", { name: "Developer features" });
	await expect(features.getByText("Project branches", { exact: true })).toBeVisible();
	await expect(features.getByText("Experimental", { exact: true })).toBeVisible();
	await expect(features.getByText("Never (starts off)", { exact: true })).toBeVisible();
	const on = page.getByRole("switch", { name: "Project branches on" });
	await expect(on).not.toBeChecked();
	await on.click({ force: true });
	await expect(on).toBeChecked();
	await expect(features.getByText(/by local-operator$/)).toBeVisible();

	await page.getByRole("tab", { name: "Branches", exact: true }).click();
	await expect(page.getByText("On main, at bbbbbbbbbb.", { exact: true })).toBeVisible();
	const local = page.getByRole("table", { name: "Local branches" });
	await expect(local.getByText("Checked out", { exact: true })).toBeVisible();
	await expect(local.getByText("Same commit as development/main", { exact: true })).toBeVisible();
	await expect(
		local.getByText("Differs from development/repo/memories", { exact: true }),
	).toBeVisible();
	await expect(local.getByText("Follows no remote branch", { exact: true })).toBeVisible();
	await expect(
		page.getByRole("table", { name: "Other checkouts" }).getByText("side", { exact: true }),
	).toBeVisible();
});
