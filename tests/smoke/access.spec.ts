import { expect, type Page, test } from "@playwright/test";
import { createDiagnosticProfiles, openDiagnosticWorkbench } from "./support/diagnostic";

async function openAccess(page: Page) {
	const { profileA, profileB } = await createDiagnosticProfiles(page);
	await openDiagnosticWorkbench(page, profileA, profileB);
	await page.getByRole("button", { name: "System", exact: true }).click();
	await page.getByRole("tab", { name: "Access", exact: true }).click();
	await expect(page).toHaveURL(/\/system\/access$/);
}

test("the Access view lists who may sign in and what each may do", async ({ page }) => {
	await openAccess(page);
	await expect(page.getByText("never sends a key or a password")).toBeVisible();
	await expect(page.getByText("2 of 2")).toBeVisible();

	// Each principal says whether it can sign in and until when.
	const ada = page.getByRole("row", { name: /^ada / });
	await expect(ada).toContainText("Can sign in");
	await expect(ada).toContainText("team-lead");
	const bot = page.getByRole("row", { name: /^build-bot / });
	await expect(bot).toContainText("Disabled");
	await expect(bot).toContainText("No end date");

	// Choosing one shows its own grant and what its roles give, inherited ones too.
	await ada.click();
	await expect(page.getByText("What ada may do")).toBeVisible();
	await expect(page.getByRole("row", { name: /^session create / })).toContainText(
		"its own grant",
	);
	await expect(page.getByRole("row", { name: /^query index list / })).toContainText(
		"role team-lead",
	);
	const narrowed = page.getByRole("row", { name: /^query execute / });
	await expect(narrowed).toContainText('rows where team = "red"; fields name, team');
	await expect(narrowed).toContainText("role team-reader");

	// Roles and sign-in methods are listed as the engine holds them.
	await expect(page.getByRole("row", { name: /^team-lead team-reader / })).toBeVisible();
	await expect(page.getByRole("row", { name: /^ada@example.test / })).toContainText("ada");
	await expect(
		page.getByRole("row", { name: /^https:\/\/sign-in.example.test rrflow key-2026 / }),
	).toBeVisible();

	// A search that matches nobody says so; a role name finds who holds it.
	const search = page.getByRole("textbox", { name: "Search principals" });
	await search.fill("nobody");
	await expect(page.getByText("No principal matched.")).toBeVisible();
	await search.fill("team-lead");
	await expect(page.getByText("1 of 2")).toBeVisible();
});

interface Capture {
	accessRequests: () => { command: string; request: Record<string, any> }[];
}

const capture = <T>(page: Page, read: (test: Capture) => T) =>
	page.evaluate((source) => {
		const test = (window as unknown as { __diagnosticCaptureTest: Capture })
			.__diagnosticCaptureTest;
		return new Function("test", `return (${source})(test)`)(test);
	}, read.toString()) as Promise<T>;

test("a principal's roles are changed by a preview and then an apply", async ({ page }) => {
	await openAccess(page);
	await page.getByRole("row", { name: /^build-bot / }).click();
	await expect(page.getByText("Change build-bot")).toBeVisible();

	// Nothing to ask until something differs from what is stored.
	const preview = page.getByRole("button", { name: "Preview change" }).first();
	const apply = page.getByRole("button", { name: "Apply change" }).first();
	await expect(preview).toBeDisabled();
	await expect(apply).toBeDisabled();

	// Give it a role and let it sign in; the engine's preview is shown first.
	await page.getByRole("textbox", { name: "Roles of build-bot" }).click();
	await page.getByRole("option", { name: "team-reader", exact: true }).click();
	await page.keyboard.press("Escape");
	await page.getByRole("switch", { name: "May sign in" }).check();
	await expect(apply).toBeDisabled();
	await preview.click();
	await expect(page.getByText("Not stored yet. Applying makes this revision 4.")).toBeVisible();
	await expect(
		page.getByText(
			"build-bot would hold team-reader, be allowed 2 things (1 today) and be able to sign in.",
		),
	).toBeVisible();
	await expect(page.getByRole("row", { name: /^build-bot / })).toContainText("Disabled");

	await apply.click();
	const bot = page.getByRole("row", { name: /^build-bot / });
	await expect(bot).toContainText("Can sign in");
	await expect(bot).toContainText("team-reader");
	await expect(page.getByText("4", { exact: true }).first()).toBeVisible();
	const change = {
		expected_revision: 3,
		changes: [
			{ change: "set_principal_roles", principal_id: "build-bot", role_ids: ["team-reader"] },
			{ change: "set_principal_disabled", principal_id: "build-bot", disabled: false },
		],
	};
	expect(await capture(page, (test) => test.accessRequests())).toEqual([
		{ command: "rrd_access_preview", request: change },
		{ command: "rrd_access_apply", request: change },
	]);
});

test("the engine's refusal of a change is shown and nothing is stored", async ({ page }) => {
	await openAccess(page);
	await page.getByRole("row", { name: /^ada / }).click();
	await page.getByRole("switch", { name: "May sign in" }).uncheck();
	await page.getByRole("button", { name: "Preview change" }).first().click();
	await expect(page.getByText("The engine refused the change")).toBeVisible();
	await expect(
		page.getByText("the change would leave its author unable to administer access"),
	).toBeVisible();
	await expect(page.getByRole("button", { name: "Apply change" }).first()).toBeDisabled();
	await expect(page.getByRole("row", { name: /^ada / })).toContainText("Can sign in");
});

test("a role is added, and one that is held cannot be removed", async ({ page }) => {
	await openAccess(page);
	// Held and inherited roles say why they stay.
	await expect(page.getByRole("button", { name: "Remove role team-lead" })).toBeDisabled();
	await expect(page.getByRole("button", { name: "Remove role team-reader" })).toBeDisabled();

	await page.getByRole("textbox", { name: "Role name" }).fill("Auditor");
	await expect(page.getByText(/Use lowercase letters/)).toBeVisible();
	await page.getByRole("textbox", { name: "Role name" }).fill("auditor");
	await expect(
		page.getByText("Choose at least one action or one role to inherit."),
	).toBeVisible();
	await page.getByRole("textbox", { name: "Actions the role allows" }).click();
	await page.getByRole("option", { name: "query execute", exact: true }).click();
	await page.keyboard.press("Escape");

	const bars = page.getByRole("button", { name: "Preview change" });
	await bars.last().click();
	await expect(
		page.getByText("The role auditor would exist, allowing 1 actions; 3 roles in all."),
	).toBeVisible();
	await page.getByRole("button", { name: "Apply change" }).last().click();
	await expect(page.getByRole("row", { name: /^auditor nothing 1 0/ })).toBeVisible();

	// Nobody holds the new role, so it can be removed again.
	await page.getByRole("button", { name: "Remove role auditor" }).click();
	await page.getByRole("button", { name: "Preview change" }).first().click();
	await expect(page.getByText("auditor would be gone, leaving 2 roles.")).toBeVisible();
	await page.getByRole("button", { name: "Apply change" }).first().click();
	await expect(page.getByRole("row", { name: /^auditor / })).toHaveCount(0);
});
