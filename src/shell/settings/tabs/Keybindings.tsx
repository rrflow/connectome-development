import { Box, Button, Divider, Group, Modal, Paper, Stack, Text } from "@mantine/core";
import { Fragment, useMemo, useState } from "react";
import { adapter } from "~/platform";
import { iconEdit, iconPlus } from "~/shared/assets/icons";
import { matchesWords } from "~/shared/lib/text";
import { ActionButton } from "~/shared/ui/controls/ActionButton";
import { Icon } from "~/shared/ui/icon/Icon";
import { Spacer } from "~/shared/ui/layout/Spacer";
import { PrimaryTitle } from "~/shared/ui/text/PrimaryTitle";
import { useCommands } from "~/shell/commands/CommandsProvider";
import { signatureOf } from "~/shell/commands/keys";
import type { Command } from "~/shell/commands/model";
import { Shortcut } from "~/shell/commands/Shortcut";
import { useConfigStore } from "~/shell/stores/config";
import { KeybindInput } from "../KeybindInput";
import { NoMatches, SettingsPage, SettingsSearch, SettingsSection } from "../layout";

/** The binding a command has until a person gives it another. */
const defaultBinding = ({ binding }: Command) => (Array.isArray(binding) ? binding : []);

export function KeybindingsTab() {
	const [search, setSearch] = useState("");
	const [editing, setEditing] = useState<Command>();
	const { categories, bindings } = useCommands();
	const changed = useConfigStore((state) => state.keybindings);

	const found = useMemo(
		() =>
			categories
				.map((category) => ({
					...category,
					commands: category.commands.filter(
						({ binding, name, aliases = [] }) =>
							binding &&
							[name, ...aliases].some((text) => matchesWords(search, text)),
					),
				}))
				.filter(({ commands }) => commands.length > 0),
		[categories, search],
	);

	return (
		<SettingsPage>
			<SettingsSearch
				placeholder="Search commands"
				value={search}
				onChange={setSearch}
			/>
			{found.length === 0 && <NoMatches>No results matched your search</NoMatches>}
			<Stack gap="xl">
				{found.map((category) => (
					<SettingsSection
						key={category.name}
						label={category.name}
					>
						<Stack gap="xs">
							{category.commands.map((command, index) => (
								<Fragment key={command.id}>
									{index > 0 && <Divider />}
									<BindingRow
										command={command}
										binding={bindings.get(command.id)}
										modified={command.id in changed}
										onEdit={() => setEditing(command)}
									/>
								</Fragment>
							))}
						</Stack>
					</SettingsSection>
				))}
			</Stack>
			<Modal
				opened={editing !== undefined}
				onClose={() => setEditing(undefined)}
			>
				{editing && (
					<BindingEditor
						key={editing.id}
						command={editing}
						onClose={() => setEditing(undefined)}
					/>
				)}
			</Modal>
		</SettingsPage>
	);
}

function BindingRow(props: {
	command: Command;
	binding?: string[];
	modified: boolean;
	onEdit: () => void;
}) {
	const bound = Boolean(props.binding?.length);
	return (
		<Group h={42}>
			<Icon
				path={props.command.icon}
				size="sm"
			/>
			<Text c="bright">{props.command.name}</Text>
			{props.modified && <Text c="obsidian">(Modified)</Text>}
			<Spacer />
			{bound ? <Shortcut value={props.binding ?? []} /> : <Text c="obsidian">&mdash;</Text>}
			<ActionButton
				ml="xl"
				variant="subtle"
				label={bound ? "Edit keybinding" : "Add keybinding"}
				onClick={props.onEdit}
			>
				<Icon path={bound ? iconEdit : iconPlus} />
			</ActionButton>
		</Group>
	);
}

/** Records a new binding, and names any command that already has it. */
function BindingEditor({ command, onClose }: { command: Command; onClose: () => void }) {
	const { setKeybinding, removeKeybinding } = useConfigStore.getState();
	const { bindings, registry } = useCommands();
	const [recorded, setRecorded] = useState<string[]>([]);
	const bound = bindings.get(command.id) ?? [];
	const standard = defaultBinding(command);

	const keys = signatureOf(recorded, adapter.platform);
	const isStandard = (binding: string[]) =>
		signatureOf(binding, adapter.platform) === signatureOf(standard, adapter.platform);
	const conflicts = [...bindings].flatMap(([id, binding]) =>
		keys && id !== command.id && signatureOf(binding, adapter.platform) === keys
			? (registry.get(id) ?? [])
			: [],
	);

	/** Keeps the standard keys as no change of the person's, so a later default applies. */
	const keep = (binding: string[]) => {
		if (isStandard(binding)) removeKeybinding(command.id);
		else setKeybinding(command.id, binding);
		onClose();
	};

	return (
		<Stack>
			<Box>
				<CommandName command={command} />
				<PrimaryTitle
					mt="xs"
					fw={500}
					c="bright"
					fz="lg"
				>
					Enter your desired keybinding
				</PrimaryTitle>
				{bound.length > 0 && (
					<Group
						gap="xs"
						mt="sm"
					>
						<Text>Currently bound to</Text>
						<Shortcut value={bound} />
					</Group>
				)}
			</Box>
			<KeybindInput
				mt="sm"
				autoFocus
				value={recorded}
				onChange={setRecorded}
				placeholder="Listening for input..."
			/>
			{conflicts.length > 0 && (
				<Paper
					bg="obsidian.9"
					mt="sm"
					p="lg"
				>
					<Text
						mb="xs"
						c="bright"
						fw={500}
					>
						Conflicting keybindings
					</Text>
					{conflicts.map((other) => (
						<CommandName
							key={other.id}
							command={other}
						/>
					))}
				</Paper>
			)}
			<Group
				mt="lg"
				grow
			>
				<Button
					color="obsidian"
					variant="light"
					onClick={onClose}
				>
					Cancel
				</Button>
				{!isStandard(bound) && (
					<Button
						color="obsidian"
						variant="light"
						onClick={() => keep(standard)}
					>
						Reset
					</Button>
				)}
				{bound.length > 0 && (
					<Button
						color="obsidian"
						variant="light"
						onClick={() => keep([])}
					>
						Remove
					</Button>
				)}
				<Button
					variant="gradient"
					disabled={!keys}
					onClick={() => keep(recorded)}
				>
					Save
				</Button>
			</Group>
		</Stack>
	);
}

const CommandName = ({ command }: { command: Command }) => (
	<Group gap="xs">
		<Icon
			path={command.icon}
			size="sm"
		/>
		<Text fz="sm">{command.name}</Text>
	</Group>
);
