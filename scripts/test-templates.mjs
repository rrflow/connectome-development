/**
 * Connection templates over the RRD profile (src/shared/util/config/templates.ts):
 * a template keeps the address, labels and runtime fields of the details it
 * was made from, applying it fills them back, and the served engram's
 * template carries its instance, project and credential file.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { applyTemplate, servedTemplate, templateOf } from "../src/shared/util/config/templates.ts";

const details = {
	id: "t1",
	name: "Team engine",
	icon: 3,
	labels: ["team", "staging"],
	authentication: { protocol: "https", hostname: "engine.example:9477", token: "" },
	runtimeInstance: "instance-1",
	runtimeSshHost: "build-box",
	runtimeProject: "/work/project",
	runtimeCredential: "/work/project/.rrflow/operator.json",
};

test("a template keeps labels and the runtime fields", () => {
	const template = templateOf(details, "t1");
	assert.deepEqual(template.labels, ["team", "staging"]);
	assert.equal(template.runtimeInstance, "instance-1");
	assert.equal(template.runtimeSshHost, "build-box");
	assert.equal(template.values.hostname, "engine.example:9477");
	assert.notEqual(template.values, details.authentication, "the address is copied, not shared");
});

test("applying a template fills a draft, and empty fields stay empty", () => {
	const draft = {
		name: "",
		icon: 0,
		authentication: { protocol: "http", hostname: "", token: "" },
	};
	applyTemplate(draft, templateOf(details, "t1"));
	assert.equal(draft.name, "Team engine");
	assert.deepEqual(draft.labels, ["team", "staging"]);
	assert.equal(draft.runtimeCredential, "/work/project/.rrflow/operator.json");
	const bare = templateOf({ ...details, labels: [], runtimeSshHost: "" }, "t2");
	assert.equal(bare.labels, undefined);
	assert.equal(bare.runtimeSshHost, undefined);
});

test("the served engram's template carries what the desktop is serving", () => {
	const template = servedTemplate({
		project: "/work/p",
		endpoint: "http://127.0.0.1:9477/",
		instance: "served-1",
		credential_path: "/work/p/.rrflow/operator.json",
		installed: true,
		origin: "desktop",
	});
	assert.deepEqual(template.values, { protocol: "http", hostname: "127.0.0.1:9477", token: "" });
	assert.equal(template.runtimeInstance, "served-1");
	assert.equal(template.runtimeProject, "/work/p");
	assert.equal(Object.keys(template.values).length, 3, "no inherited sign-in fields");
});
