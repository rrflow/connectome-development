/**
 * How a connected engine differs from the pinned one
 * (src/rrflow/connection/engine-drift.ts), read against the pinned offer
 * (src/rrflow/fixtures/engine-offer.json), which the live offer test proves
 * equal to what the pinned engine serves.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { engineDrift } from "../src/rrflow/connection/engine-drift.ts";

const offer = JSON.parse(
	readFileSync(new URL("../src/rrflow/fixtures/engine-offer.json", import.meta.url), "utf8"),
);
const pinned = { version: "1.0.0", capabilities: offer.capabilities };

test("the pinned engine differs in nothing", () => {
	assert.deepEqual(engineDrift({ ...pinned, capabilities: [...offer.capabilities] }, pinned), []);
});

test("another version is named, with the one built against", () => {
	assert.deepEqual(engineDrift({ ...pinned, version: "1.1.0" }, pinned), [
		"The engine reports version 1.1.0; this Connectome was built against 1.0.0.",
	]);
});

test("a capability missing, changed or new is named", () => {
	const [first, second, ...rest] = offer.capabilities;
	const connected = {
		version: "1.0.0",
		capabilities: [
			{ ...second, status: second.status === "stable" ? "experimental" : "stable" },
			...rest,
			{ name: "telepathy", status: "experimental" },
		],
	};
	const drift = engineDrift(connected, pinned);
	assert.equal(drift.length, 3);
	assert.ok(drift.some((line) => line.includes(`does not offer ${first.name}`)));
	assert.ok(drift.some((line) => line.includes(`offers ${second.name} as`)));
	assert.ok(
		drift.some((line) => line.includes("telepathy, which this Connectome does not know")),
	);
});
