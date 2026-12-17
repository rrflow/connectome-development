import { Group, Paper, Text } from "@mantine/core";
import type { PropsWithChildren, Ref } from "react";
import { useIsLight } from "~/shared/ui/theme/useColorScheme";

export interface GraphHeaderProps {
	/** What can be done with the picture, in one line. */
	hint: string;
	/** Both are measured, so that the picture keeps its records clear of them. */
	hintRef: Ref<HTMLDivElement>;
	controlsRef: Ref<HTMLDivElement>;
}

/**
 * The row over a graph: what can be done with it, and the buttons that move the
 * view. In a narrow pane the words wrap; they never run under the buttons.
 */
export function GraphHeader(props: PropsWithChildren<GraphHeaderProps>) {
	const { hint, hintRef, controlsRef, children } = props;
	const isLight = useIsLight();
	return (
		<Group
			pos="absolute"
			top={8}
			left={8}
			right={8}
			gap="xs"
			wrap="nowrap"
			align="flex-start"
			justify="space-between"
			style={{ pointerEvents: "none" }}
		>
			<Paper
				ref={hintRef}
				data-testid="graph-hint"
				px="sm"
				py={4}
				miw={0}
				bg={isLight ? "obsidian.0" : "obsidian.8"}
			>
				<Text
					fz="xs"
					c="slate"
				>
					{hint}
				</Text>
			</Paper>
			<Group
				ref={controlsRef}
				gap={4}
				wrap="nowrap"
				flex="none"
				style={{ pointerEvents: "auto" }}
			>
				{children}
			</Group>
		</Group>
	);
}
