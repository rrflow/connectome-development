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
} from "../src/features/access/services/snapshot.ts";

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
