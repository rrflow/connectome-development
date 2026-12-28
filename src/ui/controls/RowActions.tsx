import { Box } from "@mantine/core";
import type { PropsWithChildren, ReactNode } from "react";
import classes from "./row-actions.module.scss";

export interface RowActionsProps {
	/** Buttons over the end of the row. */
	actions: ReactNode;
	/** Beside the row's first line, for a card of several. */
	atTop?: boolean;
	className?: string;
}

/**
 * A row that opens something, with buttons of its own over its end. They are
 * beside the row and not inside it: a button in a button cannot be reached
 * from the keyboard.
 */
export const RowActions = (props: PropsWithChildren<RowActionsProps>) => (
	<Box
		pos="relative"
		className={props.className}
	>
		{props.children}
		<Box
			className={classes.actions}
			data-at-top={props.atTop || undefined}
		>
			{props.actions}
		</Box>
	</Box>
);
