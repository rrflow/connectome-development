import { useEffect } from "react";

const KEPT = "Connectome:overview";

/** A place a page leads back to, and what it is called. */
export interface Savepoint {
	path: string;
	name: string;
}

export const OVERVIEW: Savepoint = { path: "/overview", name: "Overview" };

/** Makes this page the place later pages lead back to, once it is left. */
export function useSavepoint(savepoint: Savepoint) {
	useEffect(() => () => sessionStorage.setItem(KEPT, JSON.stringify(savepoint)), [savepoint]);
}

/** Where to lead back to: the overview until another page has been left. */
export function readSavepoint(): Savepoint {
	const kept = sessionStorage.getItem(KEPT);
	return kept ? (JSON.parse(kept) as Savepoint) : OVERVIEW;
}
