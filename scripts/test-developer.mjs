/**
 * The Developer area's words, by subject: what a feature is called
 * (src/devkit/features/feature-words.ts); where a branch stands against the
 * branch it follows and what the checkout points at
 * (src/devkit/branches/branch-words.ts).
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	headText,
	saysFeatureOff,
	shortCommit,
	standing,
} from "../src/devkit/branches/branch-words.ts";
import { featureName, phaseText } from "../src/devkit/features/feature-words.ts";

const COMMIT = "0ca041617a3b69e7ea72feee98a60c35b7864495";

test("a feature key reads as words", () => {
	assert.equal(featureName("project-branches"), "Project branches");
	assert.equal(phaseText("experimental").label, "Experimental");
	assert.equal(phaseText("general").label, "General");
});

test("a branch stands against the remote branch it follows", () => {
	assert.equal(standing({ upstream: null, at_upstream: null }).kind, "none");
	assert.deepEqual(standing({ upstream: "development/main", at_upstream: true }), {
		kind: "same",
		text: "Same commit as development/main",
	});
	assert.equal(standing({ upstream: "development/main", at_upstream: false }).kind, "differs");
});

test("the checkout is said in one sentence, whatever it points at", () => {
	assert.equal(shortCommit(COMMIT), "0ca041617a");
	assert.equal(shortCommit(null), "—");
	assert.equal(
		headText({ repository: false, head: null }),
		"This project's folder is not a Git repository.",
	);
	assert.equal(
		headText({ repository: true, head: { branch: "main", commit: COMMIT } }),
		"On main, at 0ca041617a.",
	);
	assert.equal(
		headText({ repository: true, head: { branch: "main", commit: null } }),
		"On main, which has no commit yet.",
	);
	assert.equal(
		headText({ repository: true, head: { branch: null, commit: COMMIT } }),
		"Not on a branch: at commit 0ca041617a.",
	);
});

test("a refusal for a feature that is off is told apart from any other", () => {
	assert.equal(saysFeatureOff("Conflict: developer feature project-branches is off"), true);
	assert.equal(saysFeatureOff("permission denied"), false);
});
