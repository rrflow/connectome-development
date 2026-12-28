import { json } from "@codemirror/lang-json";
import { Accordion, Badge, Center, Group, ScrollArea, Stack, Text } from "@mantine/core";
import { useContextMenu } from "mantine-contextmenu";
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
import { CodeEditor } from "~/shared/ui/editor/CodeEditor";
import { Icon } from "~/shared/ui/icon/Icon";
import { useInspector } from "~/shared/ui/inspector/store";
import { useQueryWorkspace } from "../../hooks/useQueryWorkspace";
import { referenceLinks } from "../../services/reference-links";
import { type LiveAction, type LiveMessage, useQueryResults } from "../../state/results";
import { RelativeTime } from "../controls/RelativeTime";
import type { PreviewProps } from "./preview";

const LANGUAGE = [
	json(),
	referenceLinks((reference) => useInspector.getState().inspect(reference)),
];

const ACTIONS: Record<LiveAction, { color: string; icon: string }> = {
	added: { color: "green", icon: iconPlus },
	updated: { color: "orange", icon: iconHammer },
	removed: { color: "red", icon: iconDelete },
	ended: { color: "slate", icon: iconClose },
};

const NONE: LiveMessage[] = [];

/** What a message carries: the row, the row before and after, or why it ended. */
function content({ action, message, row, before }: LiveMessage): string | undefined {
	if (action === "ended") return message ? JSON.stringify(message) : undefined;
	if (!row) return undefined;
	const value = before ? { before: plainRow(before), after: plainRow(row) } : plainRow(row);
	return JSON.stringify(value, null, "\t");
}

const Nothing = ({ isLive }: { isLive: boolean }) => (
	<Center h="100%">
		<Stack align="center">
			<Icon
				path={isLive ? iconBroadcastOn : iconBroadcastOff}
				c="obsidian"
				size="lg"
			/>
			<Text c="obsidian">
				{isLive
					? "Waiting for the followed queries to add, update or remove a row..."
					: "No query is being followed. Run in Live mode to follow one."}
			</Text>
			{isLive && <Badge color="red">Listening...</Badge>}
		</Stack>
	</Center>
);

/** The rows followed queries add, update and remove, newest first. */
export function LivePreview({ tab, isLive }: PreviewProps) {
	const { client } = useQueryWorkspace();
	const { showContextMenu } = useContextMenu();
	const messages = useQueryResults((state) => state.live[tab.id]?.messages ?? NONE);

	if (messages.length === 0) return <Nothing isLive={isLive} />;

	const menu = ({ row, query, handle }: LiveMessage) =>
		showContextMenu([
			{
				key: "copy",
				hidden: !row,
				title: "Copy the row's identity",
				icon: <Icon path={iconCopy} />,
				onClick: () => void navigator.clipboard.writeText(row?.identity ?? ""),
			},
			{
				key: "stop",
				title: `Stop following query ${query}`,
				icon: <Icon path={iconDelete} />,
				onClick: () => {
					useQueryResults.getState().endLive(tab.id, handle);
					client?.closeLive(handle);
				},
			},
		]);

	return (
		<ScrollArea
			pos="absolute"
			inset="0 12px 12px"
		>
			<Accordion>
				{messages.map((message) => {
					const { color, icon } = ACTIONS[message.action];
					const text = content(message);
					return (
						<Accordion.Item
							key={message.id}
							value={message.id}
						>
							<Accordion.Control onContextMenu={menu(message)}>
								<Group>
									<Badge
										size="lg"
										color={color}
										leftSection={<Icon path={icon} />}
									>
										{message.action.toUpperCase()}
									</Badge>
									<Stack gap={0}>
										<Text>
											<RelativeTime value={message.at} />
										</Text>
										<Text
											c="obsidian"
											size="xs"
										>
											Query {message.query}
											{message.row && (
												<Text
													span
													inherit
													ff="monospace"
												>
													{" · "}
													{message.row.identity}
												</Text>
											)}
										</Text>
									</Stack>
								</Group>
							</Accordion.Control>
							{text && (
								<Accordion.Panel>
									<CodeEditor
										readOnly
										value={text}
										extensions={LANGUAGE}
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
