/*
 * What a session may do against what a view calls: the permission each
 * operation needs, the permissions a sign-in holds, and the view's state.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	holds,
	missingPermissions,
	operationActions,
	refusedChanges,
	refusedOperations,
	VIEW_NEEDS,
	viewState,
} from "../src/rrflow/views.ts";

const instance = { segments: [{ kind: "instance", id: "default" }] };
const signedIn = (...actions) => ({
	enforced: true,
	revision: 3,
	principal_id: "ada",
	grants: actions.map((action) => ({ action, resource_prefix: instance })),
});
const actions = operationActions([
	{ operation: "access-read", action: { source: "fixed", action: "security_read" } },
	{ operation: "access-preview", action: { source: "fixed", action: "security_admin" } },
	{ operation: "access-apply", action: { source: "fixed", action: "security_admin" } },
	{ operation: "audit-read", action: { source: "fixed", action: "audit_read" } },
	{ operation: "health-live" },
]);
const offer = {
	operations: new Set(["access-read", "access-preview", "access-apply", "audit-read"]),
	capabilities: [],
};

test("the catalogue says which permission each operation needs", () => {
	assert.equal(actions.get("access-apply"), "security_admin");
	assert.equal(actions.has("health-live"), false);
});

test("a sign-in holds a permission when a grant names it", () => {
	assert.equal(holds(signedIn("security_read"), "security_read"), true);
	assert.equal(holds(signedIn("security_read"), "security_admin"), false);
});

test("nothing is held back before the permissions are read or when access is not enforced", () => {
	assert.equal(holds(undefined, "security_admin"), true);
	assert.equal(holds({ enforced: false, revision: 0, grants: [] }, "security_admin"), true);
	assert.deepEqual(refusedOperations(["access-apply"], actions, undefined), []);
});

test("an operation the catalogue names no permission for is never refused here", () => {
	assert.deepEqual(refusedOperations(["health-live", "unknown"], actions, signedIn()), []);
});

test("a view the sign-in cannot read is not permitted, and says which permission", () => {
	const state = viewState("access/principals", offer, {
		actions,
		permissions: signedIn("audit_read"),
	});
	assert.equal(state.kind, "not_permitted");
	assert.deepEqual(state.refused, [{ operation: "access-read", action: "security_read" }]);
	assert.equal(missingPermissions(state.refused), "security read");
});

test("a view the sign-in can read but not change opens, and names what it may not change", () => {
	const access = { actions, permissions: signedIn("security_read") };
	assert.equal(viewState("access/principals", offer, access).kind, "ready");
	assert.deepEqual(refusedChanges("access/principals", access), [
		{ operation: "access-preview", action: "security_admin" },
		{ operation: "access-apply", action: "security_admin" },
	]);
	assert.equal(missingPermissions(refusedChanges("access/principals", access)), "security admin");
});

test("a sign-in that may do both opens the view with nothing refused", () => {
	const access = { actions, permissions: signedIn("security_read", "security_admin") };
	assert.equal(viewState("access/principals", offer, access).kind, "ready");
	assert.deepEqual(refusedChanges("access/principals", access), []);
});

test("an unserved operation is reported before a missing permission", () => {
	const state = viewState(
		"access/principals",
		{ operations: new Set(), capabilities: [] },
		{ actions, permissions: signedIn() },
	);
	assert.equal(state.kind, "unserved");
});

test("a view with no entry, and a view without change operations, refuse nothing", () => {
	const access = { actions, permissions: signedIn() };
	assert.equal(viewState("not/a/view", offer, access).kind, "ready");
	assert.deepEqual(refusedChanges("not/a/view", access), []);
	assert.equal(VIEW_NEEDS["activity/audit"].changes, undefined);
	assert.deepEqual(refusedChanges("activity/audit", access), []);
});

test("the Developer area is for a sign-in that holds the staff permission", () => {
	const developer = operationActions([
		{
			operation: "developer-feature-list",
			action: { source: "fixed", action: "developer_feature_use" },
		},
		{
			operation: "developer-feature-set",
			action: { source: "fixed", action: "developer_feature_admin" },
		},
		{
			operation: "project-branches-read",
			action: { source: "fixed", action: "developer_feature_use" },
		},
	]);
	const offers = {
		operations: new Set([
			"developer-feature-list",
			"developer-feature-set",
			"project-branches-read",
		]),
		capabilities: [],
	};
	for (const view of ["developer/features", "developer/branches"]) {
		const refused = viewState(view, offers, {
			actions: developer,
			permissions: signedIn("audit_read"),
		});
		assert.notEqual(refused.kind, "ready", `${view} is held back without the permission`);
		const staff = viewState(view, offers, {
			actions: developer,
			permissions: signedIn("developer_feature_use"),
		});
		assert.equal(staff.kind, "ready", `${view} opens for staff`);
	}
	// Staff who may look but not change are told so by the view, not refused.
	assert.deepEqual(
		refusedChanges("developer/features", {
			actions: developer,
			permissions: signedIn("developer_feature_use"),
		}).map((entry) => entry.action),
		["developer_feature_admin"],
	);
	assert.deepEqual(
		refusedChanges("developer/features", {
			actions: developer,
			permissions: signedIn("developer_feature_use", "developer_feature_admin"),
		}),
		[],
	);
});

test("the measurements open for a session that may read diagnostics and for no other", () => {
	const actions = operationActions([
		{ operation: "metrics-read", action: { source: "fixed", action: "diagnostics_read" } },
	]);
	const offers = { operations: new Set(["metrics-read"]), capabilities: [] };
	const refused = viewState("developer/measurements", offers, {
		actions,
		permissions: signedIn("audit_read"),
	});
	assert.notEqual(refused.kind, "ready");
	const allowed = viewState("developer/measurements", offers, {
		actions,
		permissions: signedIn("diagnostics_read"),
	});
	assert.equal(allowed.kind, "ready");
	// An engine from before the measurements does not offer the operation.
	const older = viewState(
		"developer/measurements",
		{ operations: new Set(), capabilities: [] },
		{ actions, permissions: signedIn("diagnostics_read") },
	);
	assert.notEqual(older.kind, "ready");
});
