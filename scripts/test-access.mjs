/*
 * The Access view's pure parts: whether a principal can sign in, what a role
 * stands for, everything a principal may do, and searching.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	effectiveGrants,
	hasNoEnd,
	matchingPrincipals,
	policyText,
	principalState,
	resourceText,
	rolesReached,
} from "../src/features/access/principals/services/snapshot.ts";

const instance = { segments: [{ kind: "instance", id: "default" }] };
const grant = (action, data_policy) => ({ action, resource_prefix: instance, data_policy });
const principal = (id, extra = {}) => ({
	id,
	kind: "user",
	credential_revision: 1,
	not_before_unix_ms: 100,
	expires_at_unix_ms: 1000,
	disabled: false,
	role_ids: [],
	grants: [grant("session_create")],
	...extra,
});
const roles = [
	{ id: "team-lead", inherits: ["team-reader"], grants: [grant("query_index_list")] },
	{
		id: "team-reader",
		inherits: [],
		grants: [
			grant("query_execute", {
				rows: [{ field: "team", value: { type: "string", value: "red" } }],
				allowed_fields: ["name", "team"],
			}),
		],
	},
];

test("a principal can sign in only inside its window and when not disabled", () => {
	assert.equal(principalState(principal("a"), 500), "active");
	assert.equal(principalState(principal("a"), 99), "not_yet");
	assert.equal(principalState(principal("a"), 1000), "expired");
	assert.equal(principalState(principal("a", { disabled: true }), 500), "disabled");
});

test("the engine's largest time is read as no end date", () => {
	assert.equal(hasNoEnd(2 ** 64), true);
	assert.equal(hasNoEnd(4_000_000_000_000), false);
});

test("a role stands for itself and everything it inherits, once each", () => {
	assert.deepEqual(rolesReached(roles, ["team-lead"]), ["team-lead", "team-reader"]);
	assert.deepEqual(rolesReached(roles, ["team-lead", "team-reader"]), [
		"team-lead",
		"team-reader",
	]);
	assert.deepEqual(rolesReached(roles, ["gone"]), ["gone"]);
});

test("what a principal may do is its own grants, then each role's", () => {
	const lead = principal("lead", { role_ids: ["team-lead"] });
	const all = effectiveGrants(lead, roles);
	assert.deepEqual(
		all.map((entry) => [entry.grant.action, entry.through]),
		[
			["session_create", null],
			["query_index_list", "team-lead"],
			["query_execute", "team-reader"],
		],
	);
});

test("a grant's narrowing is said in words, and none is null", () => {
	assert.equal(policyText(roles[0].grants[0]), null);
	assert.equal(policyText(roles[1].grants[0]), 'rows where team = "red"; fields name, team');
	assert.equal(resourceText(instance), "instance default");
});

test("searching matches a name, a kind or a role", () => {
	const people = [
		principal("ada", { role_ids: ["team-lead"] }),
		principal("build-bot", { kind: "service" }),
	];
	assert.deepEqual(
		matchingPrincipals(people, "LEAD").map((entry) => entry.id),
		["ada"],
	);
	assert.deepEqual(
		matchingPrincipals(people, "service").map((entry) => entry.id),
		["build-bot"],
	);
	assert.equal(matchingPrincipals(people, "  ").length, 2);
	assert.equal(matchingPrincipals(people, "nobody").length, 0);
});

import {
	addPrincipal,
	draftOf,
	instanceResource,
	knownActions,
	newRole,
	passwordProblem,
	principalChanges,
	principalDraftProblem,
	principalProblem,
	principalRemovalProblem,
	roleIdError,
	roleProblem,
	roleRemovalProblem,
} from "../src/features/access/principals/services/changes.ts";

const access = {
	enforced: true,
	revision: 3,
	principals: [
		principal("ada", { role_ids: ["team-lead"] }),
		principal("role-only", { grants: [], role_ids: ["team-reader"] }),
	],
	roles,
	bindings: [],
	issuers: [],
};

test("a principal's changes are only what differs from what is stored", () => {
	const ada = access.principals[0];
	assert.deepEqual(principalChanges(ada, draftOf(ada)), []);
	assert.deepEqual(
		principalChanges(ada, { roleIds: ["team-reader", "team-lead"], disabled: true }),
		[
			{
				change: "set_principal_roles",
				principal_id: "ada",
				role_ids: ["team-lead", "team-reader"],
			},
			{ change: "set_principal_disabled", principal_id: "ada", disabled: true },
		],
	);
	assert.deepEqual(principalChanges(ada, { roleIds: ["team-lead"], disabled: true }), [
		{ change: "set_principal_disabled", principal_id: "ada", disabled: true },
	]);
});

test("a principal with no grants of its own must keep a role", () => {
	const roleOnly = access.principals[1];
	assert.match(
		principalDraftProblem(roleOnly, { roleIds: [], disabled: false }),
		/at least one role/,
	);
	assert.equal(
		principalDraftProblem(roleOnly, { roleIds: ["team-lead"], disabled: false }),
		null,
	);
	assert.equal(
		principalDraftProblem(access.principals[0], { roleIds: [], disabled: false }),
		null,
	);
});

test("a role name follows the engine's identifier rule and is not taken", () => {
	assert.equal(roleIdError("auditor", roles), null);
	assert.match(roleIdError("", roles), /Give the role a name/);
	assert.match(roleIdError("Auditor", roles), /lowercase/);
	assert.match(roleIdError("-auditor", roles), /lowercase/);
	assert.match(roleIdError("team-lead", roles), /already/);
	assert.match(roleProblem("auditor", [], [], roles), /at least one/);
	assert.equal(roleProblem("auditor", ["team-reader"], [], roles), null);
});

test("a role that is held or inherited cannot be removed, and says by whom", () => {
	assert.equal(roleRemovalProblem("team-lead", access), "Held by ada.");
	const unheld = { ...access, principals: [access.principals[0]] };
	assert.equal(roleRemovalProblem("team-reader", unheld), "Inherited by team-lead.");
	assert.equal(roleRemovalProblem("nobody-holds", access), null);
});

test("a new role copies the instance and the actions from the engine's own grants", () => {
	assert.deepEqual(instanceResource(access), instance);
	assert.deepEqual(knownActions(access), ["query_execute", "query_index_list", "session_create"]);
	assert.deepEqual(
		newRole("auditor", ["team-reader"], ["session_create", "query_execute"], instance),
		{
			id: "auditor",
			inherits: ["team-reader"],
			grants: [
				{ action: "query_execute", resource_prefix: instance },
				{ action: "session_create", resource_prefix: instance },
			],
		},
	);
	assert.equal(instanceResource({ ...access, principals: [], roles: [] }), null);
});

test("a new principal needs a free, well-formed name and something it may do", () => {
	assert.match(principalProblem("", [], [], access), /Give the principal a name/);
	assert.match(principalProblem("Ada", ["team-lead"], [], access), /lowercase/);
	assert.match(principalProblem("ada", ["team-lead"], [], access), /already/);
	assert.match(principalProblem("grace", [], [], access), /could do nothing/);
	assert.equal(principalProblem("grace", ["team-lead"], [], access), null);
	assert.equal(principalProblem("grace", [], ["session_create"], access), null);
});

test("adding a principal asks for its roles and its grants on the instance, sorted", () => {
	assert.deepEqual(
		addPrincipal("grace", "service", ["b", "a"], ["session_create", "query_execute"], instance),
		{
			change: "add_principal",
			principal: {
				id: "grace",
				kind: "service",
				role_ids: ["a", "b"],
				grants: [
					{ action: "query_execute", resource_prefix: instance },
					{ action: "session_create", resource_prefix: instance },
				],
			},
		},
	);
});

test("a principal an outside identity is bound to cannot be removed, and says which", () => {
	const bound = {
		...access,
		bindings: [
			{
				id: "b",
				issuer: "i",
				subject: "ada@example.test",
				audience: "a",
				principal_id: "ada",
				disabled: false,
			},
		],
	};
	assert.equal(
		principalRemovalProblem("ada", bound),
		"Still signed in to from outside as ada@example.test.",
	);
	assert.equal(principalRemovalProblem("role-only", bound), null);
});

test("a new password is long enough, not too long, and typed the same twice", () => {
	assert.equal(passwordProblem("", ""), null);
	assert.match(passwordProblem("short", "short"), /at least 12/);
	assert.match(passwordProblem("a long enough passphrase", ""), /not the same/);
	assert.match(
		passwordProblem("a long enough passphrase", "a long enough passphrasf"),
		/not the same/,
	);
	assert.equal(passwordProblem("a long enough passphrase", "a long enough passphrase"), null);
	// Twelve bytes, not twelve characters: four of these are twelve bytes.
	assert.equal(passwordProblem("\u20ac\u20ac\u20ac\u20ac", "\u20ac\u20ac\u20ac\u20ac"), null);
	assert.match(passwordProblem("x".repeat(1025), "x".repeat(1025)), /at most 1024/);
});
