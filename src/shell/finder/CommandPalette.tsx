import { Box, Stack, Text } from "@mantine/core";
import { type KeyboardEvent, useMemo, useRef, useState } from "react";
import { iconSearch } from "~/shared/assets/icons";
import { matchesWords } from "~/shared/lib/text";
import { keepInside } from "~/shared/ui/interaction";
import { Spacer } from "~/shared/ui/layout/Spacer";
import { useCommands } from "~/shell/commands/CommandsProvider";
import type { Command, CommandCategory } from "~/shell/commands/model";
import { Shortcut } from "~/shell/commands/Shortcut";
import { useIntent } from "~/shell/intents/useIntent";
import { PreferenceInput } from "~/shell/settings/preferences/PreferenceInput";
import { useConfigStore } from "~/shell/stores/config";
import { Finder, FinderRow, NothingFound } from "./Finder";
import { findRow, useFinderSelection } from "./navigation";

/**
 * The commands a search offers. A category may show only with a search or only
 * without one; a match on a category's name offers all of it.
 */
export function findCommands(categories: CommandCategory[], search: string): CommandCategory[] {
	return categories
		.filter(({ visibility }) => visibility !== (search ? "unsearched" : "searched"))
		.map((category) => {
			const all = matchesWords(search, category.name);
			const offered = ({ name, aliases = [], unlisted }: Command) => {
				if (unlisted) return false;
				return all || [name, ...aliases].some((text) => matchesWords(search, text));
			};
			return { ...category, commands: category.commands.filter(offered) };
		})
		.filter(({ commands }) => commands.length > 0);
}

export function CommandPalette() {
	const field = useRef<HTMLInputElement>(null);
	const [opened, setOpened] = useState(false);
	const [search, setSearch] = useState("");
	const { categories, bindings, dispatch } = useCommands();
	const found = useMemo(() => findCommands(categories, search), [categories, search]);

	const choose = (command: Command) => {
		const query = search.trim();
		if (command.action.type === "preference") {
			// The preference is changed in its own row, and the palette stays.
			const input = findRow(command.id)?.querySelector("input");
			input?.click();
			if (input?.type !== "checkbox") input?.focus();
			return;
		}
		if (command.action.type === "insert") {
			setSearch(command.action.content);
			field.current?.focus();
		} else {
			dispatch(command.id);
			setOpened(false);
		}
		if (query) useConfigStore.getState().pushCommand(query);
	};

	const { selected, onKeyDown } = useFinderSelection(
		found.flatMap((category) => category.commands),
		choose,
	);

	/** Keys typed into a preference are its own; Escape goes back to the search. */
	const keepInPreference = (event: KeyboardEvent) => {
		event.stopPropagation();
		if (event.key === "Tab") event.preventDefault();
		if (event.key === "Escape") field.current?.focus();
	};

	useIntent("open-command-palette", () => {
		setSearch("");
		setOpened(true);
	});

	return (
		<Finder
			opened={opened}
			title="Connectome Search"
			icon={iconSearch}
			placeholder="What would you like to do?"
			search={search}
			searchRef={field}
			onSearch={setSearch}
			onKeyDown={onKeyDown}
			onClose={() => setOpened(false)}
		>
			{found.length === 0 ? (
				<NothingFound>No matching commands found</NothingFound>
			) : (
				<Stack p="lg">
					{found.map((category) => (
						<Box key={category.name}>
							<Text
								c="obsidian"
								fw={500}
							>
								{category.name}
							</Text>
							<Stack
								mt="xs"
								gap={2}
							>
								{category.commands.map((command) => (
									<CommandRow
										key={command.id}
										command={command}
										binding={bindings.get(command.id)}
										selected={selected === command.id}
										onChoose={choose}
										onPreferenceKey={keepInPreference}
									/>
								))}
							</Stack>
						</Box>
					))}
				</Stack>
			)}
		</Finder>
	);
}

function CommandRow(props: {
	command: Command;
	binding?: string[];
	selected: boolean;
	onChoose: (command: Command) => void;
	onPreferenceKey: (event: KeyboardEvent) => void;
}) {
	const { command, binding } = props;
	const { action } = command;
	return (
		<FinderRow
			id={command.id}
			icon={command.icon}
			disabled={command.disabled}
			selected={props.selected}
			onClick={() => props.onChoose(command)}
		>
			<Text>{command.name}</Text>
			{(binding || action.type === "preference") && <Spacer />}
			{binding && <Shortcut value={binding} />}
			{action.type === "preference" && (
				<Box
					onClick={keepInside}
					onKeyDown={props.onPreferenceKey}
				>
					<PreferenceInput
						label={props.command.name}
						control={action.control}
						compact
					/>
				</Box>
			)}
		</FinderRow>
	);
}
