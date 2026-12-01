import { json } from "@codemirror/lang-json";
import { Accordion, Badge, Center, Group, ScrollArea, Stack, Text } from "@mantine/core";
import { useContextMenu } from "mantine-contextmenu";
import { useMemo } from "react";
import { CodeEditor } from "~/components/CodeEditor";
import { Icon } from "~/components/Icon";
import { plainRow } from "~/rrflow/client/query-values";
import {
	iconBroadcastOff,
	iconBroadcastOn,
	iconClose,
	iconCopy,
	iconDelete,
	iconHammer,
	iconPlus,
} from "~/shared/assets/icons";
import { ON_FOCUS_SELECT } from "~/shared/util/text/helpers";
import { useQueryWorkspace } from "../../hooks/useQueryWorkspace";
import { useRefreshTimer } from "../../hooks/useRefreshTimer";
import { referenceLinks } from "../../services/reference-links";
import { useInspection } from "../../state/inspection";
import { type LiveAction, type LiveMessage, useQueryResults } from "../../state/results";
import { RelativeTime } from "../controls/RelativeTime";
import type { PreviewProps } from "./preview";

const ACTIONS: Record<LiveAction, { label: string; color: string; icon: string }> = {
	added: { label: "ADDED", color: "rrflow.3", icon: iconPlus },
	updated: { label: "UPDATED", color: "orange", icon: iconHammer },
	removed: { label: "REMOVED", color: "red", icon: iconDelete },
	ended: { label: "ENDED", color: "obsidian", icon: iconClose },
};

const NONE: LiveMessage[] = [];

/** What a message carries: the row, the row before and after, or why it ended. */
function body(message: LiveMessage): string | null {
	if (message.action === "ended") return message.message ? JSON.stringify(message.message) : null;
	if (!message.row) return null;
	if (message.before) {
		return JSON.stringify(
			{ before: plainRow(message.before), after: plainRow(message.row) },
			null,
			"\t",
		);
	}
	return JSON.stringify(plainRow(message.row), null, "\t");
}

/** The rows followed queries add, update and remove, newest first. */
export function LivePreview({ tab, isLive }: PreviewProps) {
	const { client } = useQueryWorkspace();
	const messages = useQueryResults((state) => state.live[tab.id]?.messages ?? NONE);
	const { showContextMenu } = useContextMenu();
	const extensions = useMemo(() => [json(), referenceLinks(useInspection.getState().open)], []);

	useRefreshTimer(30_000);

	if (messages.length === 0) {
		return (
			<Center
				h="100%"
				c="obsidian"
			>
				<Stack>
					<Icon
						path={isLive ? iconBroadcastOn : iconBroadcastOff}
						mx="auto"
						size="lg"
					/>
					{isLive
						? "Waiting for the followed queries to add, update or remove a row..."
						: "No query is being followed. Run in Live mode to follow one."}
					{isLive && (
						<Badge
							color="red"
							mx="auto"
						>
							Listening...
						</Badge>
					)}
				</Stack>
			</Center>
		);
	}

	return (
		<ScrollArea
			pos="absolute"
			top={0}
			left={12}
			right={12}
			bottom={12}
		>
			<Accordion styles={{ label: { paddingBlock: 8 } }}>
				{messages.map((message) => {
					const action = ACTIONS[message.action];
					const content = body(message);
					return (
						<Accordion.Item
							key={message.id}
							value={message.id}
						>
							<Accordion.Control
								pl="xs"
								onContextMenu={showContextMenu([
									{
										key: "copy",
										title: "Copy the row's identity",
										icon: <Icon path={iconCopy} />,
										onClick: () =>
											navigator.clipboard.writeText(
												message.row?.identity ?? "",
											),
									},
									{
										key: "stop",
										title: `Stop following query ${message.query}`,
										icon: <Icon path={iconDelete} />,
										onClick: () => {
											useQueryResults
												.getState()
												.endLive(tab.id, message.handle);
											client?.closeLive(message.handle);
										},
									},
								])}
							>
								<Group>
									<Badge
										h={28}
										color={action.color}
										variant="light"
										leftSection={
											<Icon
												path={action.icon}
												c={action.color}
											/>
										}
									>
										<Text
											c={action.color}
											fw={700}
										>
											{action.label}
										</Text>
									</Badge>
									<Stack gap={0}>
										<RelativeTime value={message.at} />
										<Text
											c="obsidian"
											size="xs"
										>
											Query {message.query}
											{message.row && (
												<>
													{" · "}
													<Text
														span
														ff="mono"
														onFocus={ON_FOCUS_SELECT}
													>
														{message.row.identity}
													</Text>
												</>
											)}
										</Text>
									</Stack>
								</Group>
							</Accordion.Control>
							{content && (
								<Accordion.Panel>
									<CodeEditor
										value={content}
										readOnly
										extensions={extensions}
									/>
								</Accordion.Panel>
							)}
						</Accordion.Item>
					);
				})}
			</Accordion>
		</ScrollArea>
	);
}
