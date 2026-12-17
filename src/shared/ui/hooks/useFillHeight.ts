import { useLayoutEffect, useRef, useState } from "react";

/**
 * The height that fills the window below an element, for a view whose panes
 * size themselves to their container inside a page that scrolls. Measured when
 * it mounts and whenever the window resizes; never less than `min`.
 */
export function useFillHeight<T extends HTMLElement>(margin = 24, min = 480) {
	const ref = useRef<T>(null);
	const [height, setHeight] = useState(min);
	useLayoutEffect(() => {
		const measure = () => {
			const top = ref.current?.getBoundingClientRect().top ?? 0;
			setHeight(Math.max(min, Math.floor(window.innerHeight - top - margin)));
		};
		measure();
		window.addEventListener("resize", measure);
		return () => window.removeEventListener("resize", measure);
	}, [margin, min]);
	return [ref, height] as const;
}
