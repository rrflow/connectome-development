import { Box, Stack } from "@mantine/core";
import { type ReactNode, useContext, useEffect } from "react";
import { createPortal } from "react-dom";
import { iconClose } from "~/shared/assets/icons";
import { ActionButton } from "~/shared/ui/controls/ActionButton";
import { Icon } from "~/shared/ui/icon/Icon";
import { InspectorContext } from "./inspector-context";

/**
 * Puts a view's details in the window's inspector column (sprint 016). The view
 * keeps its own state; only where the details appear changes.
 */
export function InspectorPanel({ children }: { children: ReactNode }) {
	const host = useContext(InspectorContext);
	const present = host?.present;

	useEffect(() => present?.(), [present]);

	if (!host?.target) return null;

	return createPortal(
		<Stack
			gap="sm"
			pos="relative"
		>
			<Box
				pos="absolute"
				top={0}
				right={0}
				style={{ zIndex: 1 }}
			>
				<ActionButton
					label="Close details"
					onClick={host.close}
				>
					<Icon path={iconClose} />
				</ActionButton>
			</Box>
			{children}
		</Stack>,
		host.target,
	);
}
