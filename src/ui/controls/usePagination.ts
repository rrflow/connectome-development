import { useState } from "react";
import { useStable } from "~/shared/hooks/useStable";
import { clampPage, pageCountOf } from "./page";

/** How many rows a page has until a person chooses. */
const PAGE_SIZE = 25;

export interface PaginationStore {
	total: number;
	pageSize: number;
	pageCount: number;
	/** The page on screen, always one there is. */
	currentPage: number;
	setTotal: (total: number) => void;
	setPageSize: (size: number) => void;
	setCurrentPage: (page: number) => void;
}

/** Which page of some rows is on screen. */
export function usePagination(): PaginationStore {
	const [total, setTotal] = useState(0);
	const [pageSize, setSize] = useState(PAGE_SIZE);
	const [page, setPage] = useState(1);
	const pageCount = pageCountOf(total, pageSize);
	const setCurrentPage = useStable((next: number) => setPage(clampPage(next, pageCount)));
	const setPageSize = useStable((size: number) => {
		setSize(size);
		setPage(1);
	});
	return {
		total,
		pageSize,
		pageCount,
		currentPage: clampPage(page, pageCount),
		setTotal,
		setPageSize,
		setCurrentPage,
	};
}
