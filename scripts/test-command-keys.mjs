/** The keys of a command: written, recorded and pressed alike (src/shell/commands/keys.ts). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { bindingOf, labelOf, signatureOf } from "../src/shell/commands/keys.ts";

const press = (key, code, ...held) => ({
	key,
	code,
	ctrlKey: held.includes("ctrl"),
	metaKey: held.includes("meta"),
	altKey: held.includes("alt"),
	shiftKey: held.includes("shift"),
});
const pressed = (platform, ...event) => signatureOf(bindingOf(press(...event), platform), platform);

test("a written shortcut is the one pressed, whatever Shift makes the key type", () => {
	const written = (binding, platform = "windows") => signatureOf(binding, platform);
	assert.equal(pressed("windows", "=", "Equal", "ctrl"), written(["mod", "equal"]));
	assert.equal(
		pressed("windows", "+", "Equal", "ctrl", "shift"),
		written(["mod", "shift", "equal"]),
	);
	assert.equal(
		pressed("windows", "_", "Minus", "ctrl", "shift"),
		written(["mod", "shift", "minus"]),
	);
	assert.equal(pressed("windows", ",", "Comma", "ctrl"), written(["mod", ","]));
	assert.equal(pressed("windows", "Enter", "Enter", "ctrl"), written(["mod", "enter"]));
	assert.equal(pressed("windows", "Enter", "NumpadEnter", "ctrl"), written(["mod", "enter"]));
	assert.equal(pressed("windows", "F10", "F10"), written(["F10"]));
	assert.equal(pressed("windows", "N", "KeyN", "ctrl", "shift"), written(["shift", "mod", "n"]));
});

test("Command is the modifier on a Mac, and Control is another key there", () => {
	assert.equal(pressed("darwin", "k", "KeyK", "meta"), signatureOf(["mod", "k"], "darwin"));
	assert.notEqual(pressed("darwin", "k", "KeyK", "ctrl"), signatureOf(["mod", "k"], "darwin"));
	assert.notEqual(pressed("windows", "k", "KeyK", "meta"), signatureOf(["mod", "k"], "windows"));
	assert.deepEqual(bindingOf(press("k", "KeyK", "meta"), "darwin"), ["mod", "k"]);
});

test("a letter is the one typed, where a layout has moved it", () => {
	// On a French keyboard the key that types W is where Z is on an English one.
	assert.equal(pressed("windows", "w", "KeyZ", "ctrl"), signatureOf(["mod", "w"], "windows"));
	// Option changes what a Mac types, so there the key's place decides.
	assert.deepEqual(bindingOf(press("∑", "KeyW", "alt"), "darwin"), ["alt", "w"]);
});

test("what an earlier Connectome recorded still works", () => {
	assert.equal(signatureOf(["ctrl", "digit7"], "windows"), "ctrl+7");
	assert.equal(pressed("windows", "7", "Digit7", "ctrl"), "ctrl+7");
	assert.equal(signatureOf(["shift", "ctrl", "comma"], "windows"), "ctrl+shift+comma");
});

test("held keys alone are no shortcut", () => {
	assert.equal(bindingOf(press("Control", "ControlLeft", "ctrl"), "windows"), null);
	assert.equal(bindingOf(press("Shift", "ShiftLeft", "shift"), "windows"), null);
	assert.equal(signatureOf([], "windows"), "");
	const at = { ...press("@", "KeyQ", "ctrl", "alt"), getModifierState: () => true };
	assert.equal(bindingOf(at, "windows"), null, "AltGr types, and is no shortcut");
	assert.equal(bindingOf({ ...press("", "") }, "windows"), null);
});

test("keys read as they are printed", () => {
	const read = (binding, platform) => binding.map((key) => labelOf(key, platform)).join(" ");
	assert.equal(read(["mod", "shift", "equal"], "windows"), "Ctrl Shift =");
	assert.equal(read(["mod", "arrowup"], "darwin"), "Command ↑");
	assert.equal(read(["meta", "f10"], "windows"), "Win F10");
});
