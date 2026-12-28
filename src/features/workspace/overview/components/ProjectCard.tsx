import {
	ActionIcon,
	Anchor,
	Badge,
	Group,
	Menu,
	Paper,
	Stack,
	Text,
	ThemeIcon,
	UnstyledButton,
} from "@mantine/core";
import { connectionProject } from "~/rrflow/projects/instances";
import { describeRrdError } from "~/rrflow/runtime";
import { iconCopy, iconDelete, iconDotsVertical, iconEdit } from "~/shared/assets/icons";
import { USER_ICONS } from "~/shared/assets/user-icons";
import { RowActions } from "~/shared/ui/controls/RowActions";
import { Icon } from "~/shared/ui/icon/Icon";
import { showError } from "~/shared/ui/notices/notify";
import type { Connection } from "~/shell/config/model/connection";
import { openConnectionEditor } from "~/shell/connections/ConnectionEditor";
import { duplicateConnection, useConnectionRemoval } from "~/shell/projects/profile-actions";
import { useServingStore } from "~/shell/stores/serving";

/** In pixels. */
const MENU_WIDTH = 34;

/** What can be done with a saved project besides opening it. */
function CardMenu({ connection }: { connection: Connection }) {
	const { remove, blocked, removesProject } = useConnectionRemoval(connection);
	const duplicate = () =>
		duplicateConnection(connection).catch((cause) =>
			showError({
				title: `${connection.name} was not copied`,
				content: describeRrdError(cause),
			}),
		);

	return (
		<Menu transitionProps={{ transition: "scale-y" }}>
			<Menu.Target>
				<ActionIcon
					color="slate"
					variant="subtle"
					aria-label={`Options for ${connection.name}`}
				>
					<Icon path={iconDotsVertical} />
				</ActionIcon>
			</Menu.Target>
			<Menu.Dropdown>
				<Menu.Item
					leftSection={<Icon path={iconEdit} />}
					onClick={() => openConnectionEditor(connection)}
				>
					Edit connection
				</Menu.Item>
				<Menu.Item
					leftSection={<Icon path={iconCopy} />}
					onClick={duplicate}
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
					disabled={blocked !== undefined}
					onClick={() => remove()}
				>
					{removesProject ? "Remove project" : "Remove profile"}
					{blocked && <Text size="xs">{blocked}</Text>}
				</Menu.Item>
			</Menu.Dropdown>
		</Menu>
	);
}

/** One saved project: what it is, whether it runs now, and the way into it. */
export function ProjectCard(props: { connection: Connection; onOpen: () => void }) {
	const { connection, onOpen } = props;
	// Set up by whoever deployed this Connectome, so it is not edited here.
	const managed = Boolean(connection.instance);
	const project = connectionProject(connection);
	const running = useServingStore(
		(state) => project !== undefined && state.instances[project]?.state === "ready",
	);

	const card = (
		<UnstyledButton
			w="100%"
			onClick={onOpen}
		>
			<Anchor
				variant="glow"
				c="var(--mantine-color-text)"
			>
				<Paper p="lg">
					<Group
						wrap="nowrap"
						align="start"
						// The room its menu takes.
						pr={managed ? undefined : MENU_WIDTH}
					>
						<ThemeIcon
							size="xl"
							variant="light"
						>
							<Icon
								size="md"
								path={USER_ICONS[connection.icon]}
							/>
						</ThemeIcon>
						<Stack
							gap={2}
							flex={1}
							miw={0}
						>
							<Text
								c="bright"
								fw={600}
								fz="xl"
								truncate
							>
								{connection.name}
							</Text>
							<Text truncate>
								{connection.runtimeName ?? connection.endpoint.host}
							</Text>
							<Group gap="xs">
								{running && (
									<Badge
										size="sm"
										color="green"
										variant="light"
									>
										Running
									</Badge>
								)}
								{managed && (
									<Badge
										size="sm"
										variant="light"
									>
										Local
									</Badge>
								)}
								{connection.labels?.map((label) => (
									<Badge
										key={label}
										size="sm"
										color="orange"
										variant="light"
									>
										{label}
									</Badge>
								))}
							</Group>
						</Stack>
					</Group>
				</Paper>
			</Anchor>
		</UnstyledButton>
	);
	if (managed) return card;
	return (
		<RowActions
			atTop
			actions={<CardMenu connection={connection} />}
		>
			{card}
		</RowActions>
	);
}
