import { Button, Menu } from "@mantine/core";
import { iconChevronDown, iconDelete } from "~/shared/assets/icons";
import { Icon } from "~/shared/ui/icon/Icon";

export interface SelectionMenuProps {
	count: number;
	canRetire: boolean;
	onSelectAll: () => void;
	onInvert: () => void;
	onClear: () => void;
	onCopyIds: () => void;
	onCopyJson: () => void;
	onRetire: () => void;
}

/** What can be done with the selected rows. "All" means every row the read holds. */
export function SelectionMenu({
	count,
	canRetire,
	onSelectAll,
	onInvert,
	onClear,
	onCopyIds,
	onCopyJson,
	onRetire,
}: SelectionMenuProps) {
	return (
		<Menu
			position="bottom-start"
			trigger="click"
			transitionProps={{ transition: "scale-y" }}
		>
			<Menu.Target>
				<Button
					size="xs"
					color="violet"
					variant="light"
					rightSection={<Icon path={iconChevronDown} />}
				>
					{count} selected
				</Button>
			</Menu.Target>
			<Menu.Dropdown w={170}>
				<Menu.Item onClick={onSelectAll}>Select all records</Menu.Item>
				<Menu.Item onClick={onInvert}>Invert selection</Menu.Item>
				<Menu.Item onClick={onClear}>Clear selection</Menu.Item>
				<Menu.Divider />
				<Menu.Item onClick={onCopyIds}>Copy all Record IDs</Menu.Item>
				<Menu.Item onClick={onCopyJson}>Copy all as JSON</Menu.Item>
				<Menu.Divider />
				<Menu.Item
					c="pink.7"
					disabled={!canRetire}
					leftSection={
						<Icon
							color="pink.7"
							path={iconDelete}
						/>
					}
					onClick={onRetire}
				>
					Retire records
				</Menu.Item>
			</Menu.Dropdown>
		</Menu>
	);
}
