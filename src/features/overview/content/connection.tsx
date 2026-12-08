import {
	ActionIcon,
	Anchor,
	Badge,
	BoxProps,
	Group,
	Menu,
	Paper,
	Stack,
	Text,
	ThemeIcon,
	UnstyledButton,
} from "@mantine/core";
import { PropsWithChildren, useRef } from "react";
import {
	duplicateConnection,
	useConnectionRemoval,
} from "~/components/ActionBar/connection-actions";
import { Icon } from "~/components/Icon";
import { Spacer } from "~/components/Spacer";
import { useStable } from "~/hooks/state/stable";
import { openConnectionEditModal } from "~/modals/edit-connection";
import { describeRrdError } from "~/rrflow/runtime";
import { iconCopy, iconDelete, iconDotsVertical, iconEdit } from "~/shared/assets/icons";
import { Connection } from "~/shared/types";
import { ON_STOP_PROPAGATION, showErrorNotification } from "~/shared/util/text/helpers";
import { USER_ICONS } from "~/shared/util/ui/user-icons";

export interface StartConnectionProps extends BoxProps {
	connection: Connection;
	onConnect: (connection: Connection) => void;
}

export function StartConnection({
	connection,
	onConnect,
	children,
	...other
}: PropsWithChildren<StartConnectionProps>) {
	const { host: hostname } = connection.endpoint;

	const containerRef = useRef<HTMLDivElement>(null);
	const isManaged = !!connection.instance;
	const target = hostname;

	const handleConnect = useStable(() => {
		onConnect(connection);
	});

	const handleEdit = useStable(() => {
		openConnectionEditModal(connection);
	});

	const handleDuplicate = useStable(() => {
		duplicateConnection(connection).catch((cause) =>
			showErrorNotification({
				title: `${connection.name} was not copied`,
				content: describeRrdError(cause),
			}),
		);
	});

	const {
		remove: handleDelete,
		blocked: removeBlocked,
		removesProject,
	} = useConnectionRemoval(connection);

	const labels = connection?.labels?.map((label, i) => (
		<Badge
			key={i}
			size="sm"
			color="violet"
			variant="light"
		>
			{label}
		</Badge>
	));

	return (
		<UnstyledButton
			onClick={handleConnect}
			{...other}
		>
			<Anchor
				variant="glow"
				c="var(--mantine-color-text)"
			>
				<Paper
					p="lg"
					ref={containerRef}
				>
					<Group
						wrap="nowrap"
						align="strech"
						flex={1}
						mt={-3}
					>
						<Group wrap="nowrap">
							<ThemeIcon
								size="xl"
								variant="light"
							>
								<Icon
									size="md"
									path={USER_ICONS[connection.icon]}
								/>
							</ThemeIcon>
							<Stack gap={0}>
								<Group gap="sm">
									<Text
										c="bright"
										fw={600}
										fz="xl"
										truncate
									>
										{connection.name}
									</Text>

									{isManaged ? (
										<Text
											fw={600}
											fz="xs"
											variant="gradient"
										>
											LOCAL
										</Text>
									) : (
										<Group gap="xs">{labels}</Group>
									)}
								</Group>
								<Text truncate>{target}</Text>
							</Stack>
						</Group>
						{!isManaged && (
							<>
								<Spacer />
								{/** biome-ignore lint/a11y/noStaticElementInteractions: It's fine */}
								<div
									onClick={ON_STOP_PROPAGATION}
									onKeyDown={ON_STOP_PROPAGATION}
								>
									<Menu
										transitionProps={{
											transition: "scale-y",
										}}
									>
										<Menu.Target>
											<ActionIcon
												color="slate"
												variant="subtle"
												component="div"
											>
												<Icon path={iconDotsVertical} />
											</ActionIcon>
										</Menu.Target>
										<Menu.Dropdown>
											<Menu.Item
												leftSection={<Icon path={iconEdit} />}
												onClick={handleEdit}
											>
												Edit connection
											</Menu.Item>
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
												disabled={removeBlocked !== undefined}
												c="red"
											>
												{removesProject
													? "Remove project"
													: "Remove profile"}
												{removeBlocked && (
													<Text size="xs">{removeBlocked}</Text>
												)}
											</Menu.Item>
										</Menu.Dropdown>
									</Menu>
								</div>
							</>
						)}
					</Group>
				</Paper>
			</Anchor>
		</UnstyledButton>
	);
}
