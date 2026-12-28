import { Group, Select, Text, TextInput } from "@mantine/core";
import { useState } from "react";
import { iconChevronLeft, iconChevronRight } from "~/shared/assets/icons";
import { Icon } from "../icon/Icon";
import { ActionButton } from "./ActionButton";
import type { PaginationStore } from "./usePagination";

const PAGE_SIZES = [10, 25, 50, 100].map((size) => ({
	label: `${size} Results per page`,
	value: String(size),
}));

export interface PaginationProps {
	store: PaginationStore;
	loading?: boolean;
}

/** Steps through pages, goes to one by its number, and sets how long a page is. */
export function Pagination({ store, loading }: PaginationProps) {
	const { currentPage, pageCount, pageSize, setCurrentPage, setPageSize } = store;
	/** What is being typed, until it is gone to. */
	const [typed, setTyped] = useState<string>();

	const go = () => {
		const page = Number.parseInt(typed ?? "", 10);
		if (!Number.isNaN(page)) setCurrentPage(page);
		setTyped(undefined);
	};

	return (
		<>
			<Group
				gap="xs"
				wrap="nowrap"
			>
				<ActionButton
					label="Previous page"
					loading={loading}
					disabled={currentPage <= 1}
					onClick={() => setCurrentPage(currentPage - 1)}
				>
					<Icon path={iconChevronLeft} />
				</ActionButton>
				<TextInput
					aria-label="Page"
					size="xs"
					maw={36}
					disabled={loading}
					value={typed ?? String(currentPage)}
					onChange={(event) => setTyped(event.currentTarget.value)}
					onBlur={go}
					onKeyDown={(event) => event.key === "Enter" && go()}
					styles={{ input: { textAlign: "center", paddingInline: 0 } }}
				/>
				<Text c="obsidian">of {pageCount} pages</Text>
				<ActionButton
					label="Next page"
					loading={loading}
					disabled={currentPage >= pageCount}
					onClick={() => setCurrentPage(currentPage + 1)}
				>
					<Icon path={iconChevronRight} />
				</ActionButton>
			</Group>
			<Select
				aria-label="Page length"
				size="xs"
				data={PAGE_SIZES}
				value={String(pageSize)}
				allowDeselect={false}
				onChange={(size) => size && setPageSize(Number(size))}
			/>
		</>
	);
}
