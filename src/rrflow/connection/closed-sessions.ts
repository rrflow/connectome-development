/**
 * When Connectome closed a profile's session itself, to stop or empty the
 * project behind it. The view of that project is still open and would sign in
 * again at once, to the engine that is about to go.
 */
const closedAt = new Map<string, number>();

/** Keeps `profile` from signing in again by itself until its engine is greeted anew. */
export const holdSession = (profile: string) => closedAt.set(profile, Date.now());

/** Whether the engine greeted at `greeted` is the one a session was closed for. */
export const isSessionHeld = (profile: string, greeted: number | undefined) =>
	(greeted ?? 0) <= (closedAt.get(profile) ?? -1);
