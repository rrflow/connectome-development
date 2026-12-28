import { Button, Menu, ScrollArea, Text, ThemeIcon, Tooltip } from "@mantine/core";
import type { ReactNode } from "react";
import type { Option } from "~/shared/ui/controls/option";
import { Icon } from "~/shared/ui/icon/Icon";

export interface ListMenuProps<T extends string> {
	/** What is chosen here, said on hover and to a screen reader. */
	label: string;
	icon?: string;
	data: Option<T>[];
	value: T;
	onChange: (value: T) => void;
	children: ReactNode;
}

/** A button that shows a choice, and the menu that changes it, each option with what it means. */
export const ListMenu = <T extends string>(props: ListMenuProps<T>) => (
	<Menu transitionProps={{ transition: "scale-y" }}>
		<Menu.Target>
			<Tooltip
				label={props.label}
				openDelay={300}
			>
				<Button
					size="xs"
					aria-label={props.label}
					leftSection={props.icon && <Icon path={props.icon} />}
				>
					{props.children}
				</Button>
			</Tooltip>
		</Menu.Target>
		<Menu.Dropdown>
			<ScrollArea.Autosize mah={250}>
				{props.data.map(({ label, value, icon, description }) => (
					<Menu.Item
						key={value}
						aria-current={value === props.value || undefined}
						onClick={() => props.onChange(value)}
						leftSection={
							icon && (
								<ThemeIcon
									mr="xs"
									variant={value === props.value ? "gradient" : "light"}
								>
									<Icon path={icon} />
								</ThemeIcon>
							)
						}
					>
						<Text
							c="bright"
							fw={500}
						>
							{label}
						</Text>
						{description && (
							<Text
								c="dimmed"
								size="sm"
							>
								{description}
							</Text>
						)}
					</Menu.Item>
				))}
			</ScrollArea.Autosize>
		</Menu.Dropdown>
	</Menu>
);
