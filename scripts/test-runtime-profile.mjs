/**
 * A saved runtime profile: a pasted address split into protocol and host,
 * the endpoint and SSH rules the native client applies, and copies.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	copyName,
	duplicateProfile,
	endpointProblem,
	isLoopbackHost,
	loopbackTls,
	profileProblems,
	reachChanged,
	splitEndpoint,
	sshProblem,
} from "../src/rrflow/client/runtime-profile.ts";

const profile = (overrides = {}) => ({
	id: "a",
	name: "Atlas",
	target: "runtime",
	icon: 0,
	queries: [{ id: "q1" }],
	activeQuery: "q1",
	queryHistory: [{ id: "h1" }],
	pinnedTables: [],
	authentication: { protocol: "http", hostname: "localhost:9477", token: "" },
	...overrides,
});

test("a pasted address is split, and what an origin never has is reported", () => {
	assert.deepEqual(splitEndpoint("https://rrd.example.com:9477/v1/health?x=1"), {
		protocol: "https",
		hostname: "rrd.example.com:9477",
		dropped: "/v1/health?x=1",
	});
	assert.deepEqual(splitEndpoint("  HTTP://127.0.0.1:9477/ "), {
		protocol: "http",
		hostname: "127.0.0.1:9477",
		dropped: "",
	});
	assert.equal(splitEndpoint("localhost:9477"), null);
	assert.equal(splitEndpoint("ws://localhost:9477"), null);
	assert.equal(splitEndpoint("https://"), null);
});

test("plain HTTP is accepted only on this machine, as the native client accepts it", () => {
	for (const host of ["localhost", "LOCALHOST", "127.0.0.1", "127.9.8.7", "[::1]"]) {
		assert.equal(isLoopbackHost(host), true, host);
	}
	for (const host of ["localhost.example.com", "128.0.0.1", "127.0.0.256", "10.0.0.1"]) {
		assert.equal(isLoopbackHost(host), false, host);
	}
	assert.equal(endpointProblem("http", "localhost:9477"), null);
	assert.equal(endpointProblem("http", "[::1]:9477"), null);
	assert.equal(endpointProblem("https", "rrd.example.com"), null);
	assert.match(
		endpointProblem("http", "rrd.example.com"),
		/Plain HTTP reaches only this machine/,
	);
	assert.match(endpointProblem("http", ""), /Enter the engine's host/);
	assert.match(endpointProblem("ws", "localhost"), /HTTP or HTTPS/);
	assert.match(endpointProblem("http", "http://localhost"), /host only/);
	for (const host of ["localhost:9477/v1", "user:pw@localhost", "localhost?x", "localhost#x"]) {
		assert.match(endpointProblem("http", host), /no path, query or sign-in/, host);
	}
});

test("HTTPS on this machine is flagged, not refused", () => {
	assert.equal(loopbackTls("https", "localhost:9477"), true);
	assert.equal(loopbackTls("https", "rrd.example.com"), false);
	assert.equal(loopbackTls("http", "localhost:9477"), false);
	assert.equal(endpointProblem("https", "localhost:9477"), null);
});

test("an SSH host must be an alias and the endpoint the forwarded loopback port", () => {
	assert.equal(sshProblem("devstation", "http", "127.0.0.1:9477"), null);
	assert.equal(sshProblem("operator@dev-station.example", "http", "127.0.0.1:9477"), null);
	for (const host of [
		"-oProxyCommand=x",
		"devstation -v",
		"user@@host",
		"host;whoami",
		"@host",
	]) {
		assert.match(sshProblem(host, "http", "127.0.0.1:9477"), /SSH config/, host);
	}
	for (const [protocol, host] of [
		["http", "localhost:9477"],
		["https", "127.0.0.1:9477"],
		["http", "127.0.0.1"],
		["http", "127.0.0.1:0"],
	]) {
		assert.match(sshProblem("devstation", protocol, host), /127\.0\.0\.1:<port>/, host);
	}
});

test("a profile lists every reason it cannot be saved", () => {
	assert.deepEqual(profileProblems(profile()), []);
	const problems = profileProblems(
		profile({
			name: " ",
			runtimeInstance: " rrd-1",
			runtimeSshHost: "devstation",
			authentication: { protocol: "http", hostname: "rrd.example.com", token: "" },
		}),
	);
	assert.equal(problems.length, 4);
	assert.match(problems[0], /name/);
	assert.match(problems[1], /Plain HTTP/);
	assert.match(problems[2], /instance ID/);
	assert.match(problems[3], /127\.0\.0\.1:<port>/);
});

test("a change to the endpoint, instance or SSH host means the open session is the old engine's", () => {
	const before = profile({ runtimeInstance: "rrd-1" });
	assert.equal(
		reachChanged(before, profile({ runtimeInstance: "rrd-1", name: "Renamed" })),
		false,
	);
	assert.equal(reachChanged(before, profile({ runtimeInstance: "rrd-2" })), true);
	assert.equal(
		reachChanged(before, profile({ runtimeInstance: "rrd-1", runtimeSshHost: "box" })),
		true,
	);
	assert.equal(
		reachChanged(
			before,
			profile({
				runtimeInstance: "rrd-1",
				authentication: { protocol: "http", hostname: "localhost:9478", token: "" },
			}),
		),
		true,
	);
	assert.equal(reachChanged(profile(), profile({ runtimeInstance: "" })), false);
});

test("a copy gets a new id, a free name and an empty history, and shares nothing", () => {
	assert.equal(copyName("Atlas", ["Atlas"]), "Atlas copy");
	assert.equal(copyName("Atlas", ["Atlas", "Atlas copy", "Atlas copy 2"]), "Atlas copy 3");
	const original = profile({ labels: ["dev"] });
	const copy = duplicateProfile(original, ["Atlas"], "b");
	assert.equal(copy.id, "b");
	assert.equal(copy.name, "Atlas copy");
	assert.deepEqual(copy.queryHistory, []);
	assert.deepEqual(copy.queries, original.queries);
	assert.deepEqual(copy.authentication, original.authentication);
	copy.labels.push("changed");
	copy.authentication.hostname = "elsewhere";
	assert.deepEqual(original.labels, ["dev"]);
	assert.equal(original.authentication.hostname, "localhost:9477");
	assert.equal(original.queryHistory.length, 1);
});
