import { Drawer, Group, Stack, Text, TextInput } from "@mantine/core";
import type { PropsWithChildren, ReactNode } from "react";
import { iconClose, iconSearch } from "~/shared/assets/icons";
import { ActionButton } from "~/shared/ui/controls/ActionButton";
import { Icon } from "~/shared/ui/icon/Icon";
import { Spacer } from "~/shared/ui/layout/Spacer";
import { PrimaryTitle } from "~/shared/ui/text/PrimaryTitle";

export interface SearchDrawerProps {
	opened: boolean;
	title: string;
	placeholder: string;
	search: string;
	/** What can be done with the whole list, before the close button. */
	actions?: ReactNode;
	/** Whether the search found nothing. */
	empty: boolean;
	onSearch: (search: string) => void;
	onClose: () => void;
}

/** A list of queries beside the editor, with a field that narrows it. */
export const SearchDrawer = (props: PropsWithChildren<SearchDrawerProps>) => (
	<Drawer
		withCloseButton={false}
		opened={props.opened}
		onClose={props.onClose}
		position="right"
		trapFocus={false}
	>
		<Stack>
			<Group gap="sm">
				<PrimaryTitle>{props.title}</PrimaryTitle>
				<Spacer />
				{props.actions}
				<ActionButton
					label="Close drawer"
					onClick={props.onClose}
				>
					<Icon path={iconClose} />
				</ActionButton>
			</Group>
			<TextInput
				autoFocus
				spellCheck={false}
				placeholder={props.placeholder}
				leftSection={<Icon path={iconSearch} />}
				value={props.search}
				onChange={(event) => props.onSearch(event.currentTarget.value)}
			/>
			{props.empty && (
				<Text
					ta="center"
					c="obsidian"
				>
					No queries to display
				</Text>
			)}
			{props.children}
		</Stack>
	</Drawer>
);

/** Whether any of the texts holds what was searched for, whatever its case. */
export const holds = (search: string, ...texts: string[]) =>
	texts.some((text) => text.toLowerCase().includes(search.toLowerCase()));
