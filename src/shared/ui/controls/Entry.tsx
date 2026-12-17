import { Button, type ButtonProps, createPolymorphicComponent } from "@mantine/core";
import clsx from "clsx";
import { forwardRef } from "react";
import { useIsLight } from "../theme/useColorScheme";
import classes from "./entry.module.scss";

export interface EntryProps extends ButtonProps {
	/** It is the one that is open. */
	isActive?: boolean;
}

const Row = forwardRef<HTMLButtonElement, EntryProps>((props, ref) => {
	const { isActive, className, variant = "subtle", ...button } = props;
	const isLight = useIsLight();
	return (
		<Button
			ref={ref}
			fullWidth
			miw={0}
			h={40}
			px={8}
			color={isLight ? "obsidian.0" : "obsidian.7"}
			{...button}
			variant={isActive ? "gradient" : variant}
			className={clsx(classes.entry, isActive && classes.active, className)}
		/>
	);
});

/** One row of a list that opens something. */
export const Entry = createPolymorphicComponent<"button", EntryProps>(Row);
