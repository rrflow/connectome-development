import { Box, ScrollArea, Stack, Text, TextInput } from "@mantine/core";
import type { PropsWithChildren, ReactNode } from "react";
import { iconSearch } from "~/shared/assets/icons";
import { Icon } from "~/shared/ui/icon/Icon";

/** The scrolling body of a settings tab. */
export const SettingsPage = ({ children }: PropsWithChildren) => (
	<ScrollArea
		pr="xl"
		flex={1}
		scrollbars="y"
		type="always"
	>
		<Box
			m="xs"
			pb={32}
		>
			{children}
		</Box>
	</ScrollArea>
);

export interface SettingsSectionProps {
	id?: string;
	label: ReactNode;
	maw?: number;
}

export const SettingsSection = ({
	id,
	label,
	maw,
	children,
}: PropsWithChildren<SettingsSectionProps>) => (
	<Box
		id={id}
		maw={maw}
	>
		<Text
			component="h2"
			m={0}
			fw={600}
			fz={20}
			c="bright"
		>
			{label}
		</Text>
		<Stack
			mt="lg"
			gap="lg"
		>
			{children}
		</Stack>
	</Box>
);

/** The field above a tab's list that narrows it. */
export const SettingsSearch = (props: {
	placeholder: string;
	value: string;
	onChange: (value: string) => void;
}) => (
	<TextInput
		autoFocus
		size="xs"
		mb="xl"
		leftSection={
			<Icon
				path={iconSearch}
				size="sm"
			/>
		}
		placeholder={props.placeholder}
		value={props.value}
		onChange={(event) => props.onChange(event.currentTarget.value)}
	/>
);

export const NoMatches = ({ children }: PropsWithChildren) => (
	<Text
		ta="center"
		c="obsidian"
		mt="xl"
	>
		{children}
	</Text>
);
