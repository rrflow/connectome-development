import { Box, Divider, Group, Paper, type PaperProps, Text } from "@mantine/core";
import clsx from "clsx";
import type { HTMLAttributes, ReactNode } from "react";
import { PanelResizeHandle, type PanelResizeHandleProps } from "react-resizable-panels";
import { Icon } from "../icon/Icon";
import { useIsLight } from "../theme/useColorScheme";
import classes from "./pane.module.scss";
import { Spacer } from "./Spacer";

export interface ContentPaneProps
	extends PaperProps,
		Omit<HTMLAttributes<HTMLDivElement>, "style" | "title"> {
	title?: string;
	icon?: string;
	/** Before the icon. */
	leftSection?: ReactNode;
	/** After the title. */
	infoSection?: ReactNode;
	/** At the far end. */
	rightSection?: ReactNode;
	/** False for contents that reach up to the head, such as a drawing. */
	withDivider?: boolean;
}

/** One part of a view that is split: a head with its name and tools, and its contents. */
export function ContentPane(props: ContentPaneProps) {
	const { title, icon, leftSection, infoSection, rightSection, ...own } = props;
	const { withDivider = true, children, className, p = "sm", ...paper } = own;
	const isLight = useIsLight();
	const headed = title || icon || leftSection || infoSection || rightSection;
	return (
		<Paper
			{...paper}
			pos="relative"
			className={clsx(classes.pane, className)}
		>
			{headed && (
				<Box className={classes.head}>
					<Group
						h={48}
						px="sm"
						gap="sm"
						wrap="nowrap"
					>
						{leftSection}
						{icon && (
							<Icon
								path={icon}
								c={isLight ? "obsidian.4" : "obsidian.3"}
							/>
						)}
						<Text
							c="bright"
							fw={600}
							flex="none"
						>
							{title}
						</Text>
						{infoSection}
						<Spacer />
						{rightSection}
					</Group>
					{withDivider && (
						<Divider
							mx="sm"
							mt={2}
						/>
					)}
				</Box>
			)}
			{children && (
				<Box
					p={p}
					pt={0}
					mt={withDivider ? "sm" : undefined}
					pos="relative"
					className={classes.content}
				>
					{children}
				</Box>
			)}
		</Paper>
	);
}

/** What is dragged between two panes. */
export const PanelDragger = (props: PanelResizeHandleProps) => (
	<PanelResizeHandle
		className={classes.dragger}
		{...props}
	/>
);
