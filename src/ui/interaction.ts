import type { FocusEvent, SyntheticEvent } from "react";

/** Keeps a press or a key inside a control from also reaching what the control sits in. */
export const keepInside = (event: SyntheticEvent) => event.stopPropagation();

/** Selects what a field holds when it takes the focus, so typing replaces it. */
export function selectContents({ currentTarget }: FocusEvent<HTMLElement>) {
	if (currentTarget instanceof HTMLInputElement) {
		currentTarget.select();
	} else {
		window.getSelection()?.selectAllChildren(currentTarget);
	}
}

/** A window that comes down from the top of the screen. */
export const SLIDE_DOWN = {
	in: { opacity: 1, transform: "translateY(0)" },
	out: { opacity: 0, transform: "translateY(-20px)" },
	transitionProperty: "transform, opacity",
};
