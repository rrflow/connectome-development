import { ActionIcon, Box, Button, Group, Menu, Modal, Stack, Text } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { type HTMLAttributes, type MouseEvent, useState } from "react";
import { useImmer } from "use-immer";
import { ConnectionNameDetails } from "~/components/ConnectionDetails/connection";
import { ConnectionLabelsDetails } from "~/components/ConnectionDetails/labels";
import { RuntimeEndpointDetails } from "~/components/ConnectionDetails/runtime";
import { Entry, type EntryProps } from "~/components/Entry";
import { Form } from "~/components/Form";
import { Icon } from "~/components/Icon";
import { Spacer } from "~/components/Spacer";
import { useSetting } from "~/hooks/app/config";
import { useStable } from "~/hooks/state/stable";
import { useConfirmation } from "~/providers/Confirmation";
import { iconCopy, iconDelete, iconDotsVertical, iconPlus } from "~/shared/assets/icons";
import type { Connection, Template } from "~/shared/types";
import { createBaseConnection } from "~/shared/util/config/defaults";
import { applyTemplate, templateOf } from "~/shared/util/config/templates";
import { newId, ON_STOP_PROPAGATION, uniqueName } from "~/shared/util/text/helpers";
import { USER_ICONS } from "~/shared/util/ui/user-icons";
import { useConfigStore } from "~/shell/stores/config";
import { SettingsSection } from "../utilities";

const CAT = "templates";

function createPlaceholder() {
	const settings = useConfigStore.getState().settings;

	return {
		...createBaseConnection(settings),
		name: "New template",
	};
}

export function TemplatesTab() {
	const [templates, setTemplates] = useSetting(CAT, "list");
	const [details, setDetails] = useImmer<Connection>(createPlaceholder());
	const [showEditor, showEditorHandle] = useDisclosure();

	const openCreator = useStable(() => {
		showEditorHandle.open();

		const existing = templates.map((t) => t.name);
		const name = uniqueName("New template", existing);

		setDetails({
			...createPlaceholder(),
			name: name,
		});
	});

	const openEditor = useStable((template: Template) => {
		showEditorHandle.open();
		const opened = { ...createPlaceholder(), id: template.id };
		applyTemplate(opened, template);
		setDetails(opened);
	});

	const saveTemplate = useStable(() => {
		const draft = [...templates];
		const index = draft.findIndex((t) => t.id === details.id);
		const template = templateOf(details, details.id);

		if (index >= 0) {
			draft[index] = template;
		} else {
			draft.push(template);
		}

		setTemplates(draft);
		showEditorHandle.close();
	});

	const handleRemove = useStable((template: Template) => {
		const index = templates.findIndex((t) => t.id === template.id);

		if (index >= 0) {
			setTemplates(templates.toSpliced(index, 1));
		}

		showEditorHandle.close();
	});

	const handleDuplicate = useStable((template: Template) => {
		const existing = templates.map((t) => t.name);
		const name = uniqueName(template.name, existing);

		setTemplates([
			...templates,
			{
				...template,
				id: newId(),
				name: name,
			},
		]);
	});

	return (
		<>
			<Box m="xs">
				<SettingsSection>
					<Text mb="xs">
						Connection templates make it easier to create new connections by pre-filling
						common connection details. <br />
						From the connection editor you can choose which template to use.
					</Text>

					{templates.map((template) => (
						<Item
							key={template.id}
							template={template}
							onOpen={openEditor}
							onRemove={handleRemove}
							onDuplicate={handleDuplicate}
						/>
					))}

					<Entry
						variant="subtle"
						onClick={openCreator}
						leftSection={<Icon path={iconPlus} />}
					>
						New template
					</Entry>
				</SettingsSection>
			</Box>

			<Modal
				opened={showEditor}
				onClose={showEditorHandle.close}
				trapFocus={false}
				size="lg"
			>
				<Form onSubmit={saveTemplate}>
					<Stack gap="xl">
						<Box>
							<Text
								fz="xl"
								fw={600}
								c="bright"
							>
								Connection
							</Text>
							<Text>Specify an icon and name for this template</Text>
						</Box>

						<ConnectionNameDetails
							value={details}
							onChange={setDetails}
						/>

						<Box mt="xl">
							<Text
								fz="xl"
								fw={600}
								c="bright"
							>
								Engine
							</Text>
							<Text>
								The engine's address, and what a project opened from this template
								expects to find there
							</Text>
						</Box>

						<RuntimeEndpointDetails
							value={details}
							onChange={setDetails}
						/>

						<Box mt="xl">
							<Text
								fz="xl"
								fw={600}
								c="bright"
							>
								Labels
							</Text>
							<Text>Add default labels to this template</Text>
						</Box>

						<ConnectionLabelsDetails
							value={details}
							onChange={setDetails}
						/>

						<Group mt="xl">
							<Button
								color="obsidian"
								variant="light"
								onClick={showEditorHandle.close}
							>
								Close
							</Button>
							<Spacer />
							<Button
								type="submit"
								variant="gradient"
							>
								{details.id ? "Save changes" : "Create"}
							</Button>
						</Group>
					</Stack>
				</Form>
			</Modal>
		</>
	);
}

interface ItemProps extends EntryProps, Omit<HTMLAttributes<HTMLButtonElement>, "style" | "color"> {
	template: Template;
	onOpen: (template: Template) => void;
	onRemove: (template: Template) => void;
	onDuplicate: (template: Template) => void;
}

function Item({ template, onOpen, onRemove, onDuplicate, ...other }: ItemProps) {
	const [showOptions, setShowOptions] = useState(false);

	const activate = useStable(() => {
		onOpen(template);
	});

	const handleOptions = useStable((e: MouseEvent) => {
		e.stopPropagation();
		setShowOptions(true);
	});

	const handleDelete = useConfirmation({
		title: "Remove template",
		message: "Are you sure you want to remove this template?",
		skippable: true,
		onConfirm() {
			onRemove(template);
		},
	});

	const handleDuplicate = useStable(() => {
		onDuplicate(template);
	});

	return (
		<Entry
			key={template.id}
			onClick={activate}
			leftSection={<Icon path={USER_ICONS[template.icon]} />}
			rightSection={
				<Menu
					opened={showOptions}
					onChange={setShowOptions}
					transitionProps={{
						transition: "scale-y",
					}}
				>
					<Menu.Target>
						<ActionIcon
							component="div"
							variant="transparent"
							onClick={handleOptions}
							aria-label="Connection options"
						>
							<Icon path={iconDotsVertical} />
						</ActionIcon>
					</Menu.Target>
					<Menu.Dropdown onClick={ON_STOP_PROPAGATION}>
						<Menu.Item
							leftSection={<Icon path={iconCopy} />}
							onClick={handleDuplicate}
						>
							Duplicate
						</Menu.Item>
						<Menu.Divider />
						<Menu.Item
							leftSection={
								<Icon
									path={iconDelete}
									c="red"
								/>
							}
							onClick={handleDelete}
							c="red"
						>
							Delete
						</Menu.Item>
					</Menu.Dropdown>
				</Menu>
			}
			{...other}
		>
			<Text truncate>{template.name}</Text>
		</Entry>
	);
}
