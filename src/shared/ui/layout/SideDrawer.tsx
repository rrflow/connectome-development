import { Drawer, Group } from "@mantine/core";
import { type PropsWithChildren, type ReactNode, useState } from "react";
import { iconClose } from "~/shared/assets/icons";
import { ActionButton } from "../controls/ActionButton";
import { Icon } from "../icon/Icon";
import { keepInside } from "../interaction";
import { PrimaryTitle } from "../text/PrimaryTitle";
import { DrawerResizer } from "./DrawerResizer";
import { Spacer } from "./Spacer";

/** How wide it opens, and how far it can be dragged, in pixels. */
const WIDTH = 650;
const NARROWEST = 500;
const WIDEST = 1500;

export interface SideDrawerProps {
	opened: boolean;
	onClose: () => void;
	icon: string;
	title: string;
	/** Between the title and the button that closes it. */
	rightSection?: ReactNode;
}

/** A part of the window that opens from the right beside what is on screen, as wide as it is dragged. */
export function SideDrawer(props: PropsWithChildren<SideDrawerProps>) {
	const { opened, onClose, icon, title, rightSection, children } = props;
	const [width, setWidth] = useState(WIDTH);
	return (
		<Drawer
			position="right"
			opened={opened}
			onClose={onClose}
			size={width}
			trapFocus={false}
			// What it is drawn over must not take its clicks for its own.
			onClick={keepInside}
			styles={{
				body: {
					display: "flex",
					flexDirection: "column",
					gap: "var(--mantine-spacing-lg)",
					height: "100%",
				},
			}}
		>
			<DrawerResizer
				minSize={NARROWEST}
				maxSize={WIDEST}
				onResize={setWidth}
			/>
			<Group gap="sm">
				<PrimaryTitle>
					<Icon
						path={icon}
						size="sm"
						mr="xs"
					/>
					{title}
				</PrimaryTitle>
				<Spacer />
				{rightSection}
				<ActionButton
					label="Close drawer"
					onClick={onClose}
				>
					<Icon path={iconClose} />
				</ActionButton>
			</Group>
			{children}
		</Drawer>
	);
}
