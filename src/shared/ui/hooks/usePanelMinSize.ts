import { useLayoutEffect, useRef, useState } from "react";

const HANDLE = "[data-panel-resize-handle-id]";

/**
 * The share of a group of panels that `pixels` take, in percent, which is how
 * the group wants a panel's smallest size. Give the ref to the group's parent.
 */
export function usePanelMinSize(pixels: number, along: "width" | "height" = "width") {
	const group = useRef<HTMLDivElement>(null);
	const [share, setShare] = useState(0);

	useLayoutEffect(() => {
		const parent = group.current;
		if (!parent) return;
		const size = along === "height" ? "offsetHeight" : "offsetWidth";
		// Only the handles of this group, not those of a group inside a panel.
		const handles = [...parent.querySelectorAll<HTMLElement>(HANDLE)].filter(
			(handle) => handle.parentElement?.parentElement === parent,
		);
		const measured = new ResizeObserver(() => {
			const room = handles.reduce((left, handle) => left - handle[size], parent[size]);
			if (room > 0) setShare((pixels / room) * 100);
		});
		for (const element of [parent, ...handles]) measured.observe(element);
		return () => measured.disconnect();
	}, [pixels, along]);

	return [share, group] as const;
}
