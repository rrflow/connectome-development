import { Button, Menu } from "@mantine/core";
import { iconChevronDown, iconDelete } from "~/shared/assets/icons";
import { Icon } from "~/shared/ui/icon/Icon";
import type { RowPage } from "../hooks/useRowPage";

const RETIRE = "pink.7";

export interface SelectionMenuProps {
	selection: RowPage["selection"];
	onCopyIds: () => void;
	onCopyJson: () => void;
	onRetire: () => void;
}

/** What can be done with the selected rows. "All" means every row on this page. */
export const SelectionMenu = ({ selection, ...does }: SelectionMenuProps) => (
	<Menu
		position="bottom-start"
		transitionProps={{ transition: "scale-y" }}
	>
		<Menu.Target>
			<Button
				size="xs"
				color="violet"
				rightSection={<Icon path={iconChevronDown} />}
			>
				{selection.rows.size} selected
			</Button>
		</Menu.Target>
		<Menu.Dropdown w={170}>
			<Menu.Item onClick={selection.all}>Select all records</Menu.Item>
			<Menu.Item onClick={selection.invert}>Invert selection</Menu.Item>
			<Menu.Item onClick={selection.clear}>Clear selection</Menu.Item>
			<Menu.Divider />
			<Menu.Item onClick={does.onCopyIds}>Copy all Record IDs</Menu.Item>
			<Menu.Item onClick={does.onCopyJson}>Copy all as JSON</Menu.Item>
			<Menu.Divider />
			<Menu.Item
				c={RETIRE}
				disabled={selection.chosen.length === 0}
				leftSection={
					<Icon
						color={RETIRE}
						path={iconDelete}
					/>
				}
				onClick={does.onRetire}
			>
				Retire records
			</Menu.Item>
		</Menu.Dropdown>
	</Menu>
);
