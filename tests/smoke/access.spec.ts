import { expect, type Page, test } from "@playwright/test";
import { createDiagnosticProfiles, openDiagnosticWorkbench } from "./support/diagnostic";

async function openAccess(page: Page) {
	const { profileA, profileB } = await createDiagnosticProfiles(page);
	await openDiagnosticWorkbench(page, profileA, profileB);
	await page.getByRole("button", { name: "Access", exact: true }).click();
	await page.getByRole("tab", { name: "Principals", exact: true }).click();
	await expect(page).toHaveURL(/\/access\/principals$/);
}

test("the Access view lists who may sign in and what each may do", async ({ page }) => {
	await openAccess(page);
	// What the page is about is one step away, for a pointer and for the keyboard.
	const explanation = page.getByText("never sends a key or a password");
	await expect(explanation).toHaveCount(0);
	const about = page.getByRole("button", { name: "About Access", exact: true });
	await about.hover();
	await expect(explanation).toBeVisible();
	await page.getByRole("tab", { name: "Principals", exact: true }).hover();
	await expect(explanation).toBeHidden();
	await page.getByRole("button", { name: "What do these words mean?" }).focus();
	await page.keyboard.press("Tab");
	await expect(about).toBeFocused();
	await expect(explanation).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(explanation).toBeHidden();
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

	const roles = page
		.locator("div")
		.filter({ hasText: /^Roles/ })
		.last();
	await roles.getByRole("button", { name: "Preview change" }).last().click();
	await expect(
		page.getByText("The role auditor would exist, allowing 1 actions; 3 roles in all."),
	).toBeVisible();
	await roles.getByRole("button", { name: "Apply change" }).last().click();
	await expect(page.getByRole("row", { name: /^auditor nothing 1 0/ })).toBeVisible();

	// Nobody holds the new role, so it can be removed again.
	await page.getByRole("button", { name: "Remove role auditor" }).click();
	await roles.getByRole("button", { name: "Preview change" }).first().click();
	await expect(page.getByText("auditor would be gone, leaving 2 roles.")).toBeVisible();
	await roles.getByRole("button", { name: "Apply change" }).first().click();
	await expect(page.getByRole("row", { name: /^auditor / })).toHaveCount(0);
});

test("a principal is added and its key is shown once", async ({ page }) => {
	await openAccess(page);
	await page.getByRole("textbox", { name: "Principal name" }).fill("ada");
	await expect(page.getByText("A principal already has that name.")).toBeVisible();
	await page.getByRole("textbox", { name: "Principal name" }).fill("grace");
	await expect(page.getByText(/or it could do nothing/)).toBeVisible();
	await page.getByRole("textbox", { name: "Roles of the new principal" }).click();
	await page.getByRole("option", { name: "team-reader", exact: true }).click();
	await page.keyboard.press("Escape");

	await page.getByText("Add a principal", { exact: true }).scrollIntoViewIfNeeded();
	const section = page
		.locator("div")
		.filter({ hasText: /^Add a principal/ })
		.last();
	await section.getByRole("button", { name: "Preview change" }).click();
	await expect(
		page.getByText(/grace would be added as a user and could sign in at once; 3 principals/),
	).toBeVisible();
	await expect(page.getByTestId("issued-key")).toHaveCount(0);
	await section.getByRole("button", { name: "Apply change" }).click();

	// The key is on screen once, and the list holds the new principal.
	await expect(page.getByText("The key for grace. It is shown once.")).toBeVisible();
	await expect(page.getByTestId("issued-key")).toHaveText(/^[0-9a-f]{64}$/);
	await expect(page.getByRole("row", { name: /^grace / })).toContainText("Can sign in");
	await expect(page.getByText("3 of 3")).toBeVisible();
	await page.getByRole("button", { name: "I have saved it" }).click();
	await expect(page.getByTestId("issued-key")).toHaveCount(0);
});

test("a key is replaced and a principal removed, each after the engine's preview", async ({
	page,
}) => {
	await openAccess(page);
	await page.getByRole("row", { name: /^build-bot / }).click();
	await page.getByRole("button", { name: "Replace its key" }).click();
	const section = page
		.locator("div")
		.filter({ hasText: /^Key and removal/ })
		.last();
	await section.getByRole("button", { name: "Preview change" }).click();
	await expect(
		page.getByText(/build-bot would get a new key \(replacement number 1\)/),
	).toBeVisible();
	await section.getByRole("button", { name: "Apply change" }).click();
	await expect(page.getByText("The key for build-bot. It is shown once.")).toBeVisible();
	await expect(page.getByText("Key rotations so far: 1.")).toBeVisible();

	// ada has an outside identity bound to it, so it cannot be removed here.
	await page.getByRole("row", { name: /^ada / }).click();
	await expect(page.getByRole("button", { name: "Remove ada" })).toBeDisabled();

	await page.getByRole("row", { name: /^build-bot / }).click();
	await page.getByRole("button", { name: "Remove build-bot" }).click();
	const again = page
		.locator("div")
		.filter({ hasText: /^Key and removal/ })
		.last();
	await again.getByRole("button", { name: "Preview change" }).click();
	await expect(page.getByText("build-bot would be gone, leaving 1 principals.")).toBeVisible();
	await again.getByRole("button", { name: "Apply change" }).click();
	await expect(page.getByRole("row", { name: /^build-bot / })).toHaveCount(0);
	await expect(page.getByText("1 of 1")).toBeVisible();
});

/** Signs the window in as a principal holding only `actions`, before the app loads. */
const signInWith = (page: Page, actions: string[]) =>
	page.addInitScript((held) => {
		(globalThis as any).__diagnosticSessionActions = held;
	}, actions);

test("a sign-in that may read access but not change it sees no change controls", async ({
	page,
}) => {
	await signInWith(page, ["session_create", "security_read"]);
	await openAccess(page);
	await expect(page.getByText("You may read this, not change it")).toBeVisible();
	await expect(page.getByText(/needs the permission security admin/)).toBeVisible();
	await expect(page.getByText("2 of 2")).toBeVisible();
	await page.getByRole("row", { name: /^ada / }).click();
	await expect(page.getByText("What ada may do")).toBeVisible();
	await expect(page.getByText("Change ada")).toHaveCount(0);
	await expect(page.getByText("Add a principal", { exact: true })).toHaveCount(0);
	await expect(page.getByText("Add a role", { exact: true })).toHaveCount(0);
	await expect(page.getByRole("button", { name: "Preview change" })).toHaveCount(0);
	await expect(page.getByRole("button", { name: /^Remove role/ })).toHaveCount(0);
});

test("a sign-in that may not read access is told which permission it lacks", async ({ page }) => {
	await signInWith(page, ["session_create"]);
	const { profileA, profileB } = await createDiagnosticProfiles(page);
	await openDiagnosticWorkbench(page, profileA, profileB);
	await page.getByRole("button", { name: "Access", exact: true }).click();
	await page.getByRole("tab", { name: "Principals", exact: true }).click();
	await expect(page.getByText("Your sign-in may not open this view")).toBeVisible();
	await expect(page.getByText(/needs the permission security read/)).toBeVisible();
	await expect(page.getByText("Policy revision")).toHaveCount(0);
});

test("a principal is given a password, typed twice, and it is taken away again", async ({
	page,
}) => {
	await openAccess(page);
	await page.getByRole("row", { name: /^build-bot / }).click();
	await expect(
		page.getByText("build-bot has no password; it signs in with its key."),
	).toBeVisible();
	await expect(page.getByRole("row", { name: /^build-bot / })).toContainText("key");

	const first = page.getByLabel("Password for build-bot", { exact: true });
	const again = page.getByLabel("Password for build-bot, again", { exact: true });
	await first.fill("short");
	await expect(page.getByText("Use at least 12 characters.")).toBeVisible();
	await first.fill("a long enough passphrase");
	await again.fill("a different passphrase!!");
	await expect(page.getByText("The two passwords are not the same.")).toBeVisible();
	const section = page
		.locator(".mantine-Paper-root")
		.filter({ hasText: "The engine keeps only a verifier of a password" });
	await expect(section.getByRole("button", { name: "Preview change" })).toBeDisabled();
	await again.fill("a long enough passphrase");
	await section.getByRole("button", { name: "Preview change" }).click();
	await expect(
		page.getByText(
			"build-bot would sign in with this password from now on. Its open sessions would end.",
		),
	).toBeVisible();
	await section.getByRole("button", { name: "Apply change" }).click();

	// Stored: the list says so, and nothing typed is left on screen.
	await expect(page.getByRole("row", { name: /^build-bot / })).toContainText("key or password");
	await expect(
		page.getByText("build-bot can sign in with its name and a password."),
	).toBeVisible();
	await expect(page.getByLabel("Password for build-bot", { exact: true })).toHaveValue("");
	const sent = (await capture(page, (test) => test.accessRequests())).filter(
		(entry) => entry.command === "rrd_access_set_password",
	);
	expect(sent.map((entry) => entry.request.apply)).toEqual([false, true]);
	expect(sent[1].request).toMatchObject({ principal_id: "build-bot", expected_revision: 3 });

	await page.getByRole("button", { name: "Take the password away" }).click();
	const taking = page
		.locator(".mantine-Paper-root")
		.filter({ hasText: "The engine keeps only a verifier of a password" });
	await taking.getByRole("button", { name: "Preview change" }).click();
	await expect(
		page.getByText(/could no longer sign in with a password, only with its key/),
	).toBeVisible();
	await taking.getByRole("button", { name: "Apply change" }).click();
	await expect(
		page.getByText("build-bot has no password; it signs in with its key."),
	).toBeVisible();
});

test("a person signs in with a name and a password, and a wrong one is refused", async ({
	page,
}) => {
	await openAccess(page);
	await page.getByRole("button", { name: "System", exact: true }).click();
	await page.getByRole("tab", { name: "Instance", exact: true }).click();
	await page.getByRole("button", { name: "Disconnect", exact: true }).click();
	await expect(
		page.getByText("Or sign in with a name and a password", { exact: false }),
	).toBeVisible();
	const signIn = page.getByRole("button", { name: "Sign in", exact: true });
	await expect(signIn).toBeDisabled();

	await page.getByLabel("Name", { exact: true }).fill("ada");
	await page.getByLabel("Password", { exact: true }).fill("not the password");
	await signIn.click();
	await expect(
		page.getByText("principal credential was rejected", { exact: false }),
	).toBeVisible();

	await page.getByLabel("Password", { exact: true }).fill("correct horse battery");
	await signIn.click();
	await expect(page.getByText("Session open", { exact: false })).toBeVisible();
	await expect(page.getByText("Signed in as")).toContainText("ada");
});
