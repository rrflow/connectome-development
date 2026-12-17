import { ActionIcon, Box, Button, Group, Menu, Modal, Stack, Text } from "@mantine/core";
import type { PropsWithChildren } from "react";
import { useState } from "react";
import { useImmer } from "use-immer";
import { ConnectionNameDetails } from "~/components/ConnectionDetails/connection";
import { ConnectionLabelsDetails } from "~/components/ConnectionDetails/labels";
import { RuntimeEndpointDetails } from "~/components/ConnectionDetails/runtime";
import { iconCopy, iconDelete, iconDotsVertical, iconPlus } from "~/shared/assets/icons";
import { USER_ICONS } from "~/shared/assets/user-icons";
import { uniqueName } from "~/shared/lib/text";
import { newId } from "~/shared/lib/values";
import type { Connection, Template } from "~/shared/types";
import { useConfirmation } from "~/shared/ui/confirm/ConfirmationProvider";
import { Entry } from "~/shared/ui/controls/Entry";
import { Form } from "~/shared/ui/controls/Form";
import { Icon } from "~/shared/ui/icon/Icon";
import { keepInside } from "~/shared/ui/interaction";
import { Spacer } from "~/shared/ui/layout/Spacer";
import { createBaseConnection } from "~/shell/config/defaults";
import { useSetting } from "~/shell/config/useSetting";
import { applyTemplate, templateOf } from "~/shell/connections/templates";
import { useConfigStore } from "~/shell/stores/config";
import { SettingsPage } from "../layout";

/** A template being edited has every field of a connection, to share its form. */
function draftOf(template?: Template): Connection {
	const draft = createBaseConnection(useConfigStore.getState().settings);
	if (template) {
		draft.id = template.id;
		applyTemplate(draft, template);
	}
	return draft;
}

export function TemplatesTab() {
	const [templates, setTemplates] = useSetting("templates", "list");
	const [editing, setEditing] = useState<{ draft: Connection; created: boolean }>();
	const free = (name: string) =>
		uniqueName(
			name,
			templates.map((template) => template.name),
		);

	const create = () =>
		setEditing({ draft: { ...draftOf(), name: free("New template") }, created: true });

	const save = (draft: Connection) => {
		const saved = templateOf(draft, draft.id);
		const at = templates.findIndex(({ id }) => id === saved.id);
		setTemplates(at < 0 ? [...templates, saved] : templates.with(at, saved));
		setEditing(undefined);
	};

	const remove = useConfirmation<Template>({
		title: "Remove template",
		message: "Are you sure you want to remove this template?",
		skippable: true,
		onConfirm: ({ id }) => setTemplates(templates.filter((template) => template.id !== id)),
	});

	return (
		<SettingsPage>
			<Stack gap="md">
				<Text mb="xs">
					Connection templates make it easier to create new connections by pre-filling
					common connection details. <br />
					From the connection editor you can choose which template to use.
				</Text>
				{templates.map((template) => (
					<TemplateRow
						key={template.id}
						template={template}
						onOpen={() => setEditing({ draft: draftOf(template), created: false })}
						onDuplicate={() =>
							setTemplates([
								...templates,
								{ ...template, id: newId(), name: free(template.name) },
							])
						}
						onRemove={() => remove(template)}
					/>
				))}
				<Entry
					variant="subtle"
					onClick={create}
					leftSection={<Icon path={iconPlus} />}
				>
					New template
				</Entry>
			</Stack>
			<Modal
				opened={editing !== undefined}
				onClose={() => setEditing(undefined)}
				trapFocus={false}
				size="lg"
			>
				{editing && (
					<TemplateEditor
						key={editing.draft.id}
						{...editing}
						onSave={save}
						onClose={() => setEditing(undefined)}
					/>
				)}
			</Modal>
		</SettingsPage>
	);
}

const Part = ({ title, about, children }: PropsWithChildren<{ title: string; about: string }>) => (
	<Stack gap="xl">
		<Box>
			<Text
				fz="xl"
				fw={600}
				c="bright"
			>
				{title}
			</Text>
			<Text>{about}</Text>
		</Box>
		{children}
	</Stack>
);

function TemplateEditor(props: {
	draft: Connection;
	created: boolean;
	onSave: (draft: Connection) => void;
	onClose: () => void;
}) {
	const [draft, setDraft] = useImmer(props.draft);
	const fields = { value: draft, onChange: setDraft };
	return (
		<Form onSubmit={() => props.onSave(draft)}>
			<Stack gap={40}>
				<Part
					title="Connection"
					about="Specify an icon and name for this template"
				>
					<ConnectionNameDetails {...fields} />
				</Part>
				<Part
					title="Engine"
					about="The engine's address, and what a project opened from this template expects to find there"
				>
					<RuntimeEndpointDetails {...fields} />
				</Part>
				<Part
					title="Labels"
					about="Add default labels to this template"
				>
					<ConnectionLabelsDetails {...fields} />
				</Part>
				<Group>
					<Button
						color="obsidian"
						variant="light"
						onClick={props.onClose}
					>
						Close
					</Button>
					<Spacer />
					<Button
						type="submit"
						variant="gradient"
					>
						{props.created ? "Create" : "Save changes"}
					</Button>
				</Group>
			</Stack>
		</Form>
	);
}

const TemplateRow = (props: {
	template: Template;
	onOpen: () => void;
	onDuplicate: () => void;
	onRemove: () => void;
}) => (
	<Entry
		onClick={props.onOpen}
		leftSection={<Icon path={USER_ICONS[props.template.icon]} />}
		rightSection={
			<Menu transitionProps={{ transition: "scale-y" }}>
				<Menu.Target>
					<ActionIcon
						component="div"
						variant="transparent"
						aria-label={`Options for ${props.template.name}`}
						onClick={keepInside}
					>
						<Icon path={iconDotsVertical} />
					</ActionIcon>
				</Menu.Target>
				<Menu.Dropdown onClick={keepInside}>
					<Menu.Item
						leftSection={<Icon path={iconCopy} />}
						onClick={props.onDuplicate}
					>
						Duplicate
					</Menu.Item>
					<Menu.Divider />
					<Menu.Item
						c="red"
						leftSection={
							<Icon
								path={iconDelete}
								c="red"
							/>
						}
						onClick={props.onRemove}
					>
						Delete
					</Menu.Item>
				</Menu.Dropdown>
			</Menu>
		}
	>
		<Text truncate>{props.template.name}</Text>
	</Entry>
);
