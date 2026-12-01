import { Box, type BoxProps, type MantineColor } from "@mantine/core";
import clsx from "clsx";
import { Icon } from "~/components/Icon";
import { iconCircleFilled } from "~/shared/assets/icons";
import classes from "./LiveIndicator.module.scss";

export interface LiveIndicatorProps extends BoxProps {
	color?: MantineColor;
}

export function LiveIndicator(props: LiveIndicatorProps) {
	const { className, color, ...rest } = props;

	const actualColor = color || "white";

	return (
		<Box
			className={clsx(classes.root, className)}
			__vars={{ "--ring-color": actualColor }}
			{...rest}
		>
			<Icon
				path={iconCircleFilled}
				title="Live query active"
				color={actualColor}
				size="xl"
			/>
		</Box>
	);
}
