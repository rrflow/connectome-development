/*
 * How long to wait before trying an engine again after it stopped answering.
 *
 * The wait doubles from one second up to thirty, and the tries never run out:
 * a project's engine stops when the computer sleeps or the engine restarts,
 * and the window should find it again without a click. The wait is spread by
 * up to a fifth so that windows open on one engine do not ask at once.
 */

/** The first wait, in milliseconds. */
export const RECONNECT_FIRST_MS = 1_000;
/** The longest wait, in milliseconds. */
export const RECONNECT_MOST_MS = 30_000;
/** The share of a wait that is spread at random. */
const SPREAD = 0.2;

/**
 * The wait before try `attempt`, counted from 1. `chance` is a number in
 * [0, 1) that spreads the wait; tests pass a fixed one.
 */
export function reconnectDelay(attempt: number, chance: number = Math.random()): number {
	const step = Math.max(1, Math.floor(attempt));
	const base = Math.min(RECONNECT_MOST_MS, RECONNECT_FIRST_MS * 2 ** Math.min(step - 1, 16));
	return Math.round(base * (1 - SPREAD * chance));
}
