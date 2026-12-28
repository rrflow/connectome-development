/**
 * The notice channel (src/shared/notices.ts): what is raised before anything
 * shows notices is kept in order and shown when the interface is ready; after
 * that a notice is shown at once.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { presentNotices, raiseNotice } from "../src/shared/notices.ts";

test("a notice raised early waits, in order, and a later one is shown at once", () => {
	const shown = [];
	raiseNotice({ kind: "error", title: "first", content: new Error("no file") });
	raiseNotice({ kind: "info", title: "second", subtitle: "opened" });
	assert.deepEqual(shown, []);

	presentNotices((notice) => shown.push(notice.title));
	assert.deepEqual(shown, ["first", "second"]);

	raiseNotice({ kind: "warning", title: "third", subtitle: "partly" });
	assert.deepEqual(shown, ["first", "second", "third"]);

	// A new presenter takes over and is not shown the old notices again.
	const later = [];
	presentNotices((notice) => later.push(notice.title));
	assert.deepEqual(later, []);
	raiseNotice({ kind: "info", title: "fourth", subtitle: "" });
	assert.deepEqual([shown.length, later], [3, ["fourth"]]);
});
