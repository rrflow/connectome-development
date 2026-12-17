import {
	Box,
	Collapse,
	Group,
	Paper,
	ScrollArea,
	Stack,
	Text,
	UnstyledButton,
} from "@mantine/core";
import { type RefObject, useState } from "react";
import { iconChevronDown, iconChevronUp } from "~/shared/assets/icons";
import { Icon } from "~/shared/ui/icon/Icon";
import type { ColorGroup } from "./groups";

/** Legend rows are fixed width so long group names truncate instead of pushing counts out. */
const LEGEND_ROW_WIDTH = 264;

export interface LegendGroup extends ColorGroup {
	/** Nodes of the group in this drawing. */
	drawn: number;
}

export interface GraphLegendProps {
	/** The legend's box, which labels on the canvas keep clear of. */
	legendRef: RefObject<HTMLDivElement>;
	title: string;
	groups: LegendGroup[];
	colors: ReadonlyMap<string, string>;
	/** The group shown alone, or `null` for every group. */
	active: string | null;
	onActivate: (group: string | null) => void;
	isLight: boolean;
}

/** A folding list of the drawing's color groups; a click shows one group alone. */
export function GraphLegend({
	legendRef,
	title,
	groups,
	colors,
	active,
	onActivate,
	isLight,
}: GraphLegendProps) {
	const [open, setOpen] = useState(true);

	return (
		<Paper
			ref={legendRef}
			pos="absolute"
			bottom={8}
			left={8}
			p={6}
			w={290}
			bg={isLight ? "obsidian.0" : "obsidian.8"}
		>
			<UnstyledButton
				px={4}
				mb={open ? 2 : 0}
				onClick={() => setOpen((value) => !value)}
				title={open ? "Hide the legend" : "Show the legend"}
			>
				<Group
					gap={6}
					wrap="nowrap"
				>
					<Text
						fz="xs"
						fw={600}
					>
						{title}
					</Text>
					<Icon
						path={open ? iconChevronDown : iconChevronUp}
						size="sm"
					/>
				</Group>
			</UnstyledButton>
			<Collapse in={open}>
				<ScrollArea.Autosize
					mah={200}
					scrollbars="y"
					type="auto"
					offsetScrollbars="y"
				>
					<Stack
						gap={0}
						w={LEGEND_ROW_WIDTH}
					>
						{groups.map((group) => {
							const shown = active === group.id;
							return (
								<UnstyledButton
									key={group.id}
									display="block"
									w="100%"
									px={4}
									py={2}
									title={shown ? "Show every group" : `Show only ${group.label}`}
									onClick={() => onActivate(shown ? null : group.id)}
									style={{
										borderRadius: "var(--mantine-radius-sm)",
										opacity: active && !shown ? 0.5 : 1,
									}}
								>
									<Group
										gap={6}
										wrap="nowrap"
									>
										<Box
											w={9}
											h={9}
											bg={colors.get(group.id)}
											style={{ borderRadius: "50%", flexShrink: 0 }}
										/>
										<Text
											fz="xs"
											truncate
											flex={1}
											miw={0}
											fw={shown ? 700 : undefined}
										>
											{group.label}
										</Text>
										<Text
											fz="xs"
											c="slate"
											ml="auto"
											style={{ flexShrink: 0 }}
										>
											{group.drawn}
										</Text>
									</Group>
								</UnstyledButton>
							);
						})}
					</Stack>
				</ScrollArea.Autosize>
			</Collapse>
		</Paper>
	);
}
