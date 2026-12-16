import { Box, Divider, Group, Modal, ScrollArea, Text, TextInput } from "@mantine/core";
import clsx from "clsx";
import type { KeyboardEvent, PropsWithChildren, Ref } from "react";
import { Entry, type EntryProps } from "~/components/Entry";
import { Icon } from "~/components/Icon";
import { Y_SLIDE_TRANSITION } from "~/shared/util/text/helpers";
import { ROW } from "./navigation";
import classes from "./style.module.scss";

export interface FinderProps {
	opened: boolean;
	title: string;
	icon: string;
	placeholder: string;
	search: string;
	searchRef?: Ref<HTMLInputElement>;
	onSearch: (search: string) => void;
	onKeyDown: (event: KeyboardEvent) => void;
	onClose: () => void;
}

/** A search field over a list, opened above whatever the window shows. */
export function Finder(props: PropsWithChildren<FinderProps>) {
	return (
		<Modal
			opened={props.opened}
			onClose={props.onClose}
			transitionProps={{ transition: Y_SLIDE_TRANSITION }}
			centered={false}
			size="lg"
			onKeyDown={props.onKeyDown}
			classNames={{ content: classes.window, body: classes.body }}
		>
			<Box p="lg">
				<Group
					mb="xs"
					gap="xs"
					c="bright"
				>
					<Icon
						path={props.icon}
						size="sm"
					/>
					<Text>{props.title}</Text>
				</Group>
				<TextInput
					ref={props.searchRef}
					autoFocus
					variant="unstyled"
					className={classes.search}
					placeholder={props.placeholder}
					value={props.search}
					spellCheck={false}
					onChange={(event) => props.onSearch(event.currentTarget.value)}
				/>
			</Box>
			<Divider mx="lg" />
			<ScrollArea.Autosize
				scrollbars="y"
				mah="calc(100vh - 225px)"
				mih={64}
			>
				{props.children}
			</ScrollArea.Autosize>
		</Modal>
	);
}

export interface FinderRowProps extends EntryProps {
	id: string;
	icon: string;
	selected: boolean;
	onClick: () => void;
}

/** One row of a finder, which the keyboard can reach from the search field. */
export const FinderRow = ({ id, icon, selected, ...entry }: FinderRowProps) => (
	<Entry
		{...{ [ROW]: id }}
		leftSection={<Icon path={icon} />}
		className={clsx(selected && classes.selected)}
		{...entry}
	/>
);

export const NothingFound = ({ children }: PropsWithChildren) => (
	<Text
		ta="center"
		py="md"
		my="xl"
		c="obsidian"
	>
		{children}
	</Text>
);
