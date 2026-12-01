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
