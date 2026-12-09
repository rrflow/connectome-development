/**
 * The canvas's dotted background follows the camera
 * (src/shared/ui/graph/camera.ts followDots).
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { followDots } from "../src/shared/ui/graph/camera.ts";

/** A camera and renderer with only what followDots reads, moved by hand. */
function fakeSigma() {
	const state = { ratio: 1, offsetX: 0, offsetY: 0 };
	const listeners = { camera: new Set(), renderer: new Set() };
	const camera = {
		getState: () => state,
		on: (_event, listener) => listeners.camera.add(listener),
		removeListener: (_event, listener) => listeners.camera.delete(listener),
	};
	const instance = {
		getCamera: () => camera,
		framedGraphToViewport: () => ({ x: state.offsetX, y: state.offsetY }),
		on: (_event, listener) => listeners.renderer.add(listener),
		removeListener: (_event, listener) => listeners.renderer.delete(listener),
	};
	const move = (next) => {
		Object.assign(state, next);
		for (const listener of listeners.camera) listener();
	};
	return { instance, listeners, move };
}

test("the dots start 24 pixels apart and anchored to the drawing", () => {
	const { instance } = fakeSigma();
	const element = { style: {} };
	followDots(instance, element);
	assert.equal(element.style.backgroundSize, "24px 24px");
	assert.equal(element.style.backgroundPosition, "0px 0px");
});

test("zooming in spreads the dots and panning moves them with the drawing", () => {
	const { instance, move } = fakeSigma();
	const element = { style: {} };
	followDots(instance, element);
	move({ ratio: 0.5, offsetX: 130, offsetY: -10 });
	assert.equal(element.style.backgroundSize, "48px 48px");
	assert.equal(element.style.backgroundPosition, "34px -10px");
});

test("zoomed far out, the dots are not drawn", () => {
	const { instance, move } = fakeSigma();
	const element = { style: {} };
	followDots(instance, element);
	move({ ratio: 4 });
	assert.equal(element.style.backgroundSize, "0 0");
});

test("stopping removes every listener it added", () => {
	const { instance, listeners } = fakeSigma();
	const stop = followDots(instance, { style: {} });
	assert.equal(listeners.camera.size, 1);
	assert.equal(listeners.renderer.size, 1);
	stop();
	assert.equal(listeners.camera.size, 0);
	assert.equal(listeners.renderer.size, 0);
});
