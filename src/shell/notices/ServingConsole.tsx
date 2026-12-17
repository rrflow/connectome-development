import { Badge, Center, Drawer, Group, Paper, ScrollArea, Text } from "@mantine/core";
import AnsiToHtml from "ansi-to-html";
import { useEffect, useRef, useState } from "react";
import { iconClose, iconDelete } from "~/shared/assets/icons";
import { ActionButton } from "~/shared/ui/controls/ActionButton";
import { Icon } from "~/shared/ui/icon/Icon";
import { Spacer } from "~/shared/ui/layout/Spacer";
import { PrimaryTitle } from "~/shared/ui/text/PrimaryTitle";
import { useIsLight } from "~/shared/ui/theme/useColorScheme";
import { useIntent } from "~/shell/intents/useIntent";
import { useDatabaseStore } from "~/stores/database";

/** How near the end, in pixels, still counts as reading the newest line. */
const FOLLOWS_WITHIN = 100;

// The engine colours its log for a terminal. `escapeXML` keeps what it logged
// as text: a value that looks like markup is shown and never rendered.
const terminal = new AnsiToHtml({
	fg: "#fff",
	bg: "#000",
	newline: true,
	escapeXML: true,
	colors: { 4: "#3993d4" },
});

/** What the local engine writes while it serves. */
export function ServingConsole() {
	const [opened, setOpened] = useState(false);
	const serving = useDatabaseStore((state) => state.isServing);
	const lines = useDatabaseStore((state) => state.consoleOutput);
	const clear = useDatabaseStore((state) => state.clearConsole);
	const light = useIsLight();
	const view = useRef<HTMLDivElement>(null);

	// Follow new lines, unless the person scrolled up to read older ones.
	// biome-ignore lint/correctness/useExhaustiveDependencies: runs for each new line
	useEffect(() => {
		const area = view.current;
		if (!area) return;
		const below = area.scrollHeight - area.scrollTop - area.clientHeight;
		if (below < FOLLOWS_WITHIN) area.scrollTop = area.scrollHeight;
	}, [lines]);

	useIntent("open-serving-console", () => setOpened(true));

	return (
		<Drawer
			withCloseButton={false}
			opened={opened}
			onClose={() => setOpened(false)}
			position="bottom"
			styles={{ body: { display: "flex", flexDirection: "column", height: "100%" } }}
		>
			<Group
				mb="md"
				gap="sm"
			>
				<PrimaryTitle>Serving output</PrimaryTitle>
				<Badge
					variant="dot"
					color={serving ? "green" : "pink.9"}
				>
					{serving ? "Online" : "Offline"}
				</Badge>
				<Spacer />
				<ActionButton
					label="Clear console"
					onClick={clear}
				>
					<Icon path={iconDelete} />
				</ActionButton>
				<ActionButton
					label="Close console"
					onClick={() => setOpened(false)}
				>
					<Icon path={iconClose} />
				</ActionButton>
			</Group>
			<Paper
				flex={1}
				mih={0}
				p="xs"
				bg={light ? "obsidian.1" : "obsidian.9"}
			>
				{lines.length === 0 ? (
					<Center h="100%">
						<Text c="obsidian">No messages to display</Text>
					</Center>
				) : (
					<ScrollArea
						h="100%"
						viewportRef={view}
					>
						{lines.map((line, index) => (
							<Text
								key={index}
								c="obsidian"
								ff="JetBrains Mono"
								// biome-ignore lint/security/noDangerouslySetInnerHtml: the converter escapes the line
								dangerouslySetInnerHTML={{ __html: terminal.toHtml(line) }}
							/>
						))}
					</ScrollArea>
				)}
			</Paper>
		</Drawer>
	);
}
