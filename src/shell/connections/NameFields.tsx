import { ActionIcon, Group, Popover, SimpleGrid, TextInput, Tooltip } from "@mantine/core";
import { useState } from "react";
import { USER_ICONS } from "~/shared/assets/user-icons";
import { Icon } from "~/shared/ui/icon/Icon";
import type { ConnectionFieldsProps } from "./fields";

const WIDTH = 500;

/** A connection's icon, chosen from a grid, and its name. */
export function NameFields({ value, onChange }: ConnectionFieldsProps) {
	const [choosing, setChoosing] = useState(false);
	const choose = (icon: number) => {
		setChoosing(false);
		onChange((draft) => {
			draft.icon = icon;
		});
	};
	return (
		<Group
			gap="md"
			maw={WIDTH}
		>
			<Popover
				opened={choosing}
				onChange={setChoosing}
				position="bottom-start"
			>
				<Popover.Target>
					<Tooltip label="Customize icon">
						<ActionIcon
							variant="light"
							size="lg"
							aria-label="Customize icon"
							onClick={() => setChoosing(!choosing)}
						>
							<Icon path={USER_ICONS[value.icon]} />
						</ActionIcon>
					</Tooltip>
				</Popover.Target>
				<Popover.Dropdown>
					<SimpleGrid
						cols={8}
						spacing={4}
					>
						{USER_ICONS.map((path, icon) => (
							<ActionIcon
								key={path}
								variant={value.icon === icon ? "gradient" : "subtle"}
								aria-label={`Select icon ${icon + 1}`}
								aria-pressed={value.icon === icon}
								onClick={() => choose(icon)}
							>
								<Icon path={path} />
							</ActionIcon>
						))}
					</SimpleGrid>
				</Popover.Dropdown>
			</Popover>
			<TextInput
				autoFocus
				flex={1}
				aria-label="Connection name"
				placeholder="Connection name"
				value={value.name}
				onChange={({ currentTarget: { value: name } }) =>
					onChange((draft) => {
						draft.name = name;
					})
				}
			/>
		</Group>
	);
}
