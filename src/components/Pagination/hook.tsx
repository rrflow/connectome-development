import { useState } from "react";
import { useStable } from "~/hooks/state/stable";
import { clampPage as clampTo, pageCountOf } from "./page";

export interface PaginationStore {
	total: number;
	currentPage: number;
	pageSize: number;
	pageCount: number;
	clampPage: (page: number) => number;
	setTotal: (total: number) => void;
	setCurrentPage: (page: number) => void;
	setPageSize: (size: number) => void;
	previousPage: () => void;
	nextPage: () => void;
}

export function usePagination(): PaginationStore {
	const [total, setTotal] = useState(0);
	const [currentPage, setCurrentPage] = useState(1);
	const [pageSize, setPageSize] = useState(25);
	const pageCount = pageCountOf(total, pageSize);

	const previousPage = useStable(() => {
		setCurrentPage(clampTo(currentPage - 1, pageCount));
	});

	const nextPage = useStable(() => {
		setCurrentPage(clampTo(currentPage + 1, pageCount));
	});

	const clampPage = useStable((page: number) => clampTo(page, pageCount));

	const updateCurrentPage = useStable((page: number) => {
		setCurrentPage(clampPage(page));
	});

	const updatePageSize = useStable((size: number) => {
		setPageSize(size);
		setCurrentPage(1);
	});

	return {
		total,
		currentPage,
		pageSize,
		pageCount,
		clampPage,
		setTotal,
		setCurrentPage: updateCurrentPage,
		setPageSize: updatePageSize,
		previousPage,
		nextPage,
	};
}
