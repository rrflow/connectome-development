import { Box } from "@mantine/core";
import { type PointerEvent, useState } from "react";
import { clamp } from "~/shared/lib/values";
import classes from "./pane.module.scss";

export interface DrawerResizerProps {
	minSize: number;
	maxSize: number;
	onResize: (width: number) => void;
}

/** The left edge of a drawer that opens from the right, dragged to make it wider. */
export function DrawerResizer({ minSize, maxSize, onResize }: DrawerResizerProps) {
	const [resizing, setResizing] = useState(false);
	const drag = (event: PointerEvent) => {
		if (resizing) onResize(clamp(window.innerWidth - event.clientX, minSize, maxSize));
	};
	return (
		<Box
			pos="absolute"
			left={0}
			top={0}
			bottom={0}
			pr={7}
			className={classes.resizer}
			data-resizing={resizing || undefined}
			onPointerDown={(event) => {
				event.preventDefault();
				// The pointer stays this edge's, wherever it goes, until it is let go.
				event.currentTarget.setPointerCapture(event.pointerId);
				setResizing(true);
			}}
			onPointerMove={drag}
			onLostPointerCapture={() => setResizing(false)}
		/>
	);
}
