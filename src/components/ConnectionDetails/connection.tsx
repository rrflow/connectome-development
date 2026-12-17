import { ActionIcon, Box, Group, Popover, SimpleGrid, TextInput, Tooltip } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { Updater } from "use-immer";
import { USER_ICONS } from "~/shared/assets/user-icons";
import { Connection } from "~/shared/types";
import { Icon } from "~/shared/ui/icon/Icon";

export interface ConnectionNameDetailsProps {
	value: Connection;
	onChange: Updater<Connection>;
}

export function ConnectionNameDetails({ value, onChange }: ConnectionNameDetailsProps) {
	const [showIcons, showIconsHandle] = useDisclosure();

	const updateIcon = (index: number) => {
		showIconsHandle.close();

		onChange((draft) => {
			draft.icon = index;
		});
	};

	return (
		<Group
			gap="md"
			maw={500}
		>
			<Box>
				<Popover
					opened={showIcons}
					onClose={showIconsHandle.close}
					position="bottom-start"
				>
					<Popover.Target>
						<Tooltip label="Customize icon">
							<ActionIcon
								variant="light"
								onClick={showIconsHandle.toggle}
								aria-label="Customize icon"
								size="lg"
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
							{USER_ICONS.map((icon, i) => (
								<ActionIcon
									key={i}
									variant={value.icon === i ? "gradient" : "subtle"}
									onClick={() => updateIcon(i)}
									aria-label={`Select icon ${i + 1}`}
								>
									<Icon path={icon} />
								</ActionIcon>
							))}
						</SimpleGrid>
					</Popover.Dropdown>
				</Popover>
			</Box>
			<TextInput
				flex={1}
				placeholder="Connection name"
				value={value.name}
				autoFocus
				onChange={(e) =>
					onChange((draft) => {
						draft.name = e.currentTarget.value;
					})
				}
			/>
		</Group>
	);
}
