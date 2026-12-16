import { Box, type MantineColor } from "@mantine/core";
import clsx from "clsx";
import classes from "./LiveIndicator.module.scss";

/** A pulsing dot beside a query that is being followed. */
export const LiveIndicator = (props: { color: MantineColor; className?: string }) => (
	<Box
		role="img"
		aria-label="Live query active"
		c={props.color}
		className={clsx(classes.dot, props.className)}
	/>
);
