import { Box, Indicator, Text, Tooltip } from "@mantine/core";
import type { ReactNode } from "react";
import { useRouteMatcher } from "~/app/router/useLocation";
import { Entry } from "~/shared/ui/controls/Entry";
import { Icon } from "~/shared/ui/icon/Icon";
import { useInterfaceStore } from "~/shell/stores/interface";
import classes from "./navigation-icon.module.scss";

export interface NavigationIconProps {
	name: ReactNode;
	icon: string;
	/** The addresses at which this is where the person is. */
	match?: string[];
	/** Marks it as having something new. */
	indicator?: boolean;
	/** Says the name on hover, for a sidebar too narrow to show it. */
	withTooltip?: boolean;
	onClick: () => void;
	onMouseEnter?: () => void;
}

/** One place in the sidebar. */
export function NavigationIcon(props: NavigationIconProps) {
	const { name, icon, match = [], indicator, withTooltip, onClick, onMouseEnter } = props;
	const here = useRouteMatcher(match) && match.length > 0;
	return (
		<Tooltip
			label={name}
			position="right"
			disabled={!withTooltip}
			offset={14}
			openDelay={300}
		>
			<Box w="100%">
				<Entry
					className={classes.place}
					isActive={here}
					aria-current={here ? "page" : undefined}
					onMouseEnter={onMouseEnter}
					onClick={() => {
						useInterfaceStore.getState().setOverlaySidebar(false);
						onClick();
					}}
					leftSection={
						<Indicator disabled={!indicator || here}>
							<Icon
								path={icon}
								size="lg"
							/>
						</Indicator>
					}
				>
					<Text
						span
						inherit
						truncate
						lh="normal"
					>
						{name}
					</Text>
				</Entry>
			</Box>
		</Tooltip>
	);
}
