/**
 * Notices anything may raise. Code below the interface (the platform adapters,
 * the engine's client) says that something happened; the interface, which is
 * above them, decides how it is shown. A notice raised before the interface
 * is ready waits for it, in the order it was raised.
 */

export type RaisedNotice =
	| { kind: "info" | "warning"; title: string; subtitle: string }
	| { kind: "error"; title: string; content: unknown };

type Presenter = (notice: RaisedNotice) => void;

let presenter: Presenter | null = null;
const waiting: RaisedNotice[] = [];

/** Says that something happened, to whoever shows notices. */
export function raiseNotice(notice: RaisedNotice) {
	if (presenter) presenter(notice);
	else waiting.push(notice);
}

/** Becomes the one that shows notices, and shows what was raised before it. */
export function presentNotices(next: Presenter) {
	presenter = next;
	for (const notice of waiting.splice(0)) next(notice);
}
