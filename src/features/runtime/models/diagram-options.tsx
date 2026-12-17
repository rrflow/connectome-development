import { Button, Popover, Select, Stack, Text } from "@mantine/core";
import { useMemo } from "react";
import { DESIGNER_LINE_STYLES, DESIGNER_LINKS } from "~/shared/config/constants";
import { useSetting } from "~/shell/config/useSetting";
import { useConfigStore } from "~/shell/stores/config";
import {
	chooseDiagram,
	type DiagramOptions,
	hasOwnChoices,
	resolveDiagram,
} from "./diagram-choices";

/**
 * The options one project's schema diagram draws with, and a way to change
 * them. A change made here is the project's own and outlives a change to the
 * app's default in Settings; picking the default again forgets it.
 */
export function useDiagramOptions(connection: string) {
	const [layout] = useSetting("appearance", "defaultDiagramLayout");
	const [nodeContent] = useSetting("appearance", "defaultDiagramNodeContent");
	const [lineStyle] = useSetting("appearance", "defaultDiagramLineStyle");
	const [linkMode] = useSetting("appearance", "defaultDiagramLinkMode");
	const [hoverFocus] = useSetting("appearance", "defaultDiagramHoverFocus");
	const choices = useConfigStore(
		(state) => state.connections.find((entry) => entry.id === connection)?.diagram,
	);
	const defaults = useMemo<DiagramOptions>(
		() => ({ layout, nodeContent, lineStyle, linkMode, hoverFocus }),
		[layout, nodeContent, lineStyle, linkMode, hoverFocus],
	);
	const options = useMemo(() => resolveDiagram(defaults, choices), [defaults, choices]);
	const choose = <K extends keyof DiagramOptions>(key: K, value: DiagramOptions[K]) => {
		const current = useConfigStore
			.getState()
			.connections.find((entry) => entry.id === connection)?.diagram;
		useConfigStore.getState().updateConnection({
			id: connection,
			diagram: chooseDiagram(defaults, current, key, value),
		});
	};
	const reset = () => useConfigStore.getState().updateConnection({ id: connection, diagram: {} });
	return { options, choose, reset, ownChoices: hasOwnChoices(choices) };
}

/** The diagram's less used options, and the way back to the app's defaults. */
export function DiagramOptionsMenu({
	options,
	choose,
	reset,
	ownChoices,
}: ReturnType<typeof useDiagramOptions>) {
	return (
		<Popover
			width={280}
			position="bottom-end"
			shadow="md"
		>
			<Popover.Target>
				<Button variant="light">Diagram options</Button>
			</Popover.Target>
			<Popover.Dropdown>
				<Stack gap="sm">
					<Select
						label="Links"
						data={DESIGNER_LINE_STYLES}
						value={options.lineStyle}
						allowDeselect={false}
						onChange={(value) =>
							value && choose("lineStyle", value as DiagramOptions["lineStyle"])
						}
					/>
					<Select
						label="Links drawn"
						data={DESIGNER_LINKS}
						value={options.linkMode}
						allowDeselect={false}
						onChange={(value) =>
							value && choose("linkMode", value as DiagramOptions["linkMode"])
						}
					/>
					<Text
						size="xs"
						c="dimmed"
					>
						{ownChoices
							? "This project keeps its own diagram choices."
							: "This project follows the defaults in Settings."}
					</Text>
					{ownChoices && (
						<Button
							variant="subtle"
							onClick={reset}
						>
							Use the app's defaults
						</Button>
					)}
				</Stack>
			</Popover.Dropdown>
		</Popover>
	);
}
