import {
	ActionIcon,
	Anchor,
	Badge,
	Box,
	Group,
	Menu,
	Paper,
	Stack,
	Text,
	ThemeIcon,
	UnstyledButton,
} from "@mantine/core";
import {
	duplicateConnection,
	useConnectionRemoval,
} from "~/components/ActionBar/connection-actions";
import { Icon } from "~/components/Icon";
import { openConnectionEditModal } from "~/modals/edit-connection";
import { connectionProject } from "~/rrflow/projects/instances";
import { describeRrdError } from "~/rrflow/runtime";
import { iconCopy, iconDelete, iconDotsVertical, iconEdit } from "~/shared/assets/icons";
import type { Connection } from "~/shared/types";
import { ON_STOP_PROPAGATION, showErrorNotification } from "~/shared/util/text/helpers";
import { USER_ICONS } from "~/shared/util/ui/user-icons";
import { useDatabaseStore } from "~/stores/database";

/** What can be done with a saved project besides opening it. */
function CardMenu({ connection }: { connection: Connection }) {
	const { remove, blocked, removesProject } = useConnectionRemoval(connection);
	const duplicate = () =>
		duplicateConnection(connection).catch((cause) =>
			showErrorNotification({
				title: `${connection.name} was not copied`,
				content: describeRrdError(cause),
			}),
		);

	return (
		<Menu transitionProps={{ transition: "scale-y" }}>
			<Menu.Target>
				<ActionIcon
					component="div"
					role="button"
					color="slate"
					variant="subtle"
					aria-label={`Options for ${connection.name}`}
					onClick={ON_STOP_PROPAGATION}
				>
					<Icon path={iconDotsVertical} />
				</ActionIcon>
			</Menu.Target>
			<Menu.Dropdown onClick={ON_STOP_PROPAGATION}>
				<Menu.Item
					leftSection={<Icon path={iconEdit} />}
					onClick={() => openConnectionEditModal(connection)}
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
					onClick={remove}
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
	const running = useDatabaseStore(
		(state) => project !== undefined && state.instances[project]?.state === "ready",
	);

	return (
		<UnstyledButton onClick={onOpen}>
			<Anchor
				variant="glow"
				c="var(--mantine-color-text)"
			>
				<Paper p="lg">
					<Group
						wrap="nowrap"
						align="start"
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
						{!managed && (
							<Box onKeyDown={ON_STOP_PROPAGATION}>
								<CardMenu connection={connection} />
							</Box>
						)}
					</Group>
				</Paper>
			</Anchor>
		</UnstyledButton>
	);
}
