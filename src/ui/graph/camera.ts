import type Sigma from "sigma";
import type { EdgeAttributes, NodeAttributes } from "./live-layout";

/** Camera ratio when the focus is a single node; 1 shows the whole graph. */
const SINGLE_FOCUS_RATIO = 0.5;
/** Room around focused nodes, and the closest the camera zooms to a group. */
const FOCUS_PADDING = 1.4;
const MIN_FOCUS_RATIO = 0.2;

/** Frames the focused nodes: one node closely, a group with room around it. */
export function bringIntoView(
	instance: Sigma<NodeAttributes, EdgeAttributes>,
	nodes: Iterable<string>,
) {
	const points = [...nodes].flatMap((node) => {
		const display = instance.getNodeDisplayData(node);
		return display ? [display] : [];
	});
	if (points.length === 0) return;
	const xs = points.map((point) => point.x);
	const ys = points.map((point) => point.y);
	const [minX, maxX, minY, maxY] = [
		Math.min(...xs),
		Math.max(...xs),
		Math.min(...ys),
		Math.max(...ys),
	];
	const extent = Math.max(maxX - minX, maxY - minY) * FOCUS_PADDING;
	const ratio =
		points.length === 1 ? SINGLE_FOCUS_RATIO : Math.min(1, Math.max(MIN_FOCUS_RATIO, extent));
	instance
		.getCamera()
		.animate({ x: (minX + maxX) / 2, y: (minY + maxY) / 2, ratio }, { duration: 400 });
}

/** Gap between background dots at the camera's starting zoom, in pixels. */
const DOT_SPACING = 24;
/** Closer than this the dots read as a texture, so they are not drawn. */
const MIN_DOT_SPACING = 8;

/**
 * Moves and scales the element's dotted background with the camera, so the
 * dots pan and zoom with the drawing. Returns the function that stops it.
 */
export function followDots(instance: Sigma<NodeAttributes, EdgeAttributes>, element: HTMLElement) {
	const camera = instance.getCamera();
	const place = () => {
		const spacing = DOT_SPACING / camera.getState().ratio;
		const anchor = instance.framedGraphToViewport({ x: 0, y: 0 });
		element.style.backgroundSize =
			spacing < MIN_DOT_SPACING ? "0 0" : `${spacing}px ${spacing}px`;
		element.style.backgroundPosition = `${anchor.x % spacing}px ${anchor.y % spacing}px`;
	};
	place();
	camera.on("updated", place);
	instance.on("resize", place);
	return () => {
		camera.removeListener("updated", place);
		instance.removeListener("resize", place);
	};
}

/**
 * Draws again whenever the element's own size changes. Sigma hears only the
 * window, so a drawing made before its panel had its room stayed as small as
 * the panel was then. Returns the function that stops it.
 */
export function followSize(instance: Sigma<NodeAttributes, EdgeAttributes>, element: HTMLElement) {
	const changed = new ResizeObserver(() => instance.scheduleRefresh());
	changed.observe(element);
	return () => changed.disconnect();
}
