import { type KeyboardEvent, useEffect, useState } from "react";

/** The attribute a row carries so it can be found and scrolled to. */
export const ROW = "data-finder-row";

export const findRow = (id: string) =>
	document.querySelector<HTMLElement>(`[${ROW}="${CSS.escape(id)}"]`);

/**
 * Moves a selection through a list from the search field: the arrows and Tab
 * step and wrap around, Enter chooses. A selection that a search filtered
 * away falls back to the first row.
 */
export function useFinderSelection<T extends { id: string }>(
	items: T[],
	choose: (item: T) => void,
	initial?: string,
) {
	const [wanted, setWanted] = useState(initial);
	const index = Math.max(
		items.findIndex((item) => item.id === wanted),
		0,
	);
	const selected = items[index]?.id;

	useEffect(() => {
		if (selected) findRow(selected)?.scrollIntoView({ block: "nearest" });
	}, [selected]);

	const onKeyDown = (event: KeyboardEvent) => {
		if (items.length === 0) return;
		if (event.key === "Enter") {
			choose(items[index]);
			return;
		}
		const back = event.key === "ArrowUp" || (event.key === "Tab" && event.shiftKey);
		if (!back && event.key !== "ArrowDown" && event.key !== "Tab") return;
		event.preventDefault();
		event.stopPropagation();
		setWanted(items[(index + (back ? items.length - 1 : 1)) % items.length].id);
	};

	return { selected, onKeyDown };
}
