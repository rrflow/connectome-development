/**
 * The page rules every paged view shares. A page number starts at 1, and an
 * empty set still has its one, empty, page: a page 0 would read rows from a
 * negative offset, which the engine refuses.
 */

/** How many pages `total` rows fill, at least one. */
export function pageCountOf(total: number, pageSize: number): number {
	return Math.max(1, Math.ceil(total / pageSize));
}

/** `page` held between the first page and the last; not a number is page 1. */
export function clampPage(page: number, pageCount: number): number {
	if (Number.isNaN(page)) {
		return 1;
	}
	return Math.max(1, Math.min(page, pageCount));
}
