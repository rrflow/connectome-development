import { Box } from "@mantine/core";
import { adapter } from "~/adapter";
import type { MiniAdapter } from "~/adapter/mini";
import { Scaffold } from "~/components/Scaffold";
import { MiniQueryView } from "~/features/query";
import { useIsLight } from "~/hooks/ui/theme";
import { CommandsProvider } from "~/providers/Commands";
import { KeybindListener } from "./KeybindListener";

export function MiniRunScreen() {
	const { appearance, transparent } = adapter as MiniAdapter;
	const isLight = useIsLight();

	return (
		<Scaffold>
			<Box
				h="100vh"
				p={appearance === "plain" ? 0 : "md"}
				style={{
					backgroundColor: transparent
						? undefined
						: `var(--mantine-color-obsidian-${isLight ? 0 : 9})`,
				}}
			>
				<CommandsProvider>
					<KeybindListener />
					<MiniQueryView />
				</CommandsProvider>
			</Box>
		</Scaffold>
	);
}
