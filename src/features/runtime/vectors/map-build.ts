import type { RrdMapPointView, RrdVectorMapProgressView } from "~/rrflow/session";

/** Searches finished before the remaining time is estimated from their pace. */
const MIN_SEARCHES_FOR_ESTIMATE = 8;

/**
 * A similarity-map build in progress. It lives in the query cache rather than
 * component state, so switching lenses mid-build keeps the progress.
 */
export interface MapBuild extends Omit<RrdVectorMapProgressView, "points"> {
	/** The drawn points, known as soon as the searches start. */
	points: RrdMapPointView[];
	/** When the searches started, on this window's clock. */
	startedAt: number;
}

/** The next build state after one progress message. */
export function advance(previous: MapBuild | null | undefined, message: RrdVectorMapProgressView) {
	const { points, ...progress } = message;
	// The first message arrives as the searches start, with the points.
	if (points) return { ...progress, points, startedAt: Date.now() };
	return previous ? { ...previous, ...progress } : null;
}

export function percent(build: MapBuild) {
	return build.total === 0 ? 100 : (build.searched / build.total) * 100;
}

/** Remaining time at the pace of the searches so far, once there is a pace. */
export function remaining(build: MapBuild) {
	if (build.searched < MIN_SEARCHES_FOR_ESTIMATE || build.searched >= build.total) return null;
	const perSearch = (Date.now() - build.startedAt) / build.searched;
	const seconds = Math.ceil((perSearch * (build.total - build.searched)) / 1000);
	return seconds < 60 ? `about ${seconds} s left` : `about ${Math.ceil(seconds / 60)} min left`;
}
