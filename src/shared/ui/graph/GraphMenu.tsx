import { Box, Menu } from "@mantine/core";
import { Icon } from "~/components/Icon";
import {
	iconFullscreen,
	iconMagnifyMinus,
	iconMagnifyPlus,
	iconRefresh,
	iconTarget,
} from "~/shared/assets/icons";

/** Where the menu opened, in the canvas's own pixels, and the node under the pointer. */
export interface MenuPoint {
	x: number;
	y: number;
	node: string | null;
}

export interface GraphMenuProps {
	at: MenuPoint | null;
	/** The label of the node the menu opened on. */
	nodeLabel: (node: string) => string;
	onClose: () => void;
	onZoomIn: () => void;
	onZoomOut: () => void;
	onFit: () => void;
	/** A drawing updated in place can be laid out afresh; one laid out on every change cannot. */
	canLayout: boolean;
	onLayout: () => void;
	onSelect: (node: string) => void;
}

/**
 * The canvas's right-click menu: select the node under the pointer, zoom,
 * fit the drawing to the view or lay it out again.
 */
export function GraphMenu({
	at,
	nodeLabel,
	onClose,
	onZoomIn,
	onZoomOut,
	onFit,
	canLayout,
	onLayout,
	onSelect,
}: GraphMenuProps) {
	return (
		<Menu
			opened={at !== null}
			onChange={(opened) => !opened && onClose()}
			position="bottom-start"
			offset={2}
			withinPortal={false}
		>
			<Menu.Target>
				<Box
					pos="absolute"
					left={at?.x ?? 0}
					top={at?.y ?? 0}
					w={1}
					h={1}
					style={{ pointerEvents: "none" }}
				/>
			</Menu.Target>
			<Menu.Dropdown>
				{at?.node && (
					<>
						<Menu.Item
							leftSection={<Icon path={iconTarget} />}
							onClick={() => at.node && onSelect(at.node)}
						>
							Select {nodeLabel(at.node)}
						</Menu.Item>
						<Menu.Divider />
					</>
				)}
				<Menu.Item
					leftSection={<Icon path={iconMagnifyPlus} />}
					onClick={onZoomIn}
				>
					Zoom in
				</Menu.Item>
				<Menu.Item
					leftSection={<Icon path={iconMagnifyMinus} />}
					onClick={onZoomOut}
				>
					Zoom out
				</Menu.Item>
				<Menu.Item
					leftSection={<Icon path={iconFullscreen} />}
					onClick={onFit}
				>
					Fit to view
				</Menu.Item>
				{canLayout && (
					<Menu.Item
						leftSection={<Icon path={iconRefresh} />}
						onClick={onLayout}
					>
						Lay out again
					</Menu.Item>
				)}
			</Menu.Dropdown>
		</Menu>
	);
}
