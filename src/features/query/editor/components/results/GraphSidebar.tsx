import {
	Badge,
	Box,
	Button,
	Checkbox,
	Divider,
	Group,
	ScrollArea,
	Select,
	Stack,
	Text,
} from "@mantine/core";
import { useState } from "react";
import type { RrdNodeView } from "~/rrflow/session";
import { iconEyeOff, iconPlus, iconRelation, iconReset, iconSearch } from "~/shared/assets/icons";
import type { ColorGroup } from "~/shared/ui/graph/groups";
import { Icon } from "~/shared/ui/icon/Icon";

export type ExpandDirection = "OUTGOING" | "INCOMING" | "BOTH";

export interface GraphSidebarProps {
	records: number;
	edges: number;
	stray: number;
	kinds: ColorGroup[];
	hiddenKinds: string[];
	onToggleKind: (kind: string) => void;
	/** The relation kinds drawn, with how many edges each has. */
	relationKinds: { kind: string; count: number }[];
	hiddenRelations: string[];
	onToggleRelation: (kind: string) => void;
	showStray: boolean;
	onShowStray: (show: boolean) => void;
	straightEdges: boolean;
	onStraightEdges: (straight: boolean) => void;
	onConfigureLabels: () => void;
	/** Relations the engine's schema lists, to expand a record along. */
	relations: string[];
	selected: RrdNodeView | null;
	expanding: boolean;
	onInspect: () => void;
	onExpand: (relation: string, direction: ExpandDirection) => void;
	onHide: () => void;
	onReset: () => void;
}

const DIRECTIONS = [
	{ value: "BOTH", label: "Both ways" },
	{ value: "OUTGOING", label: "Outgoing" },
	{ value: "INCOMING", label: "Incoming" },
];

/** Counts, kinds to show, and what to do with the chosen record. */
export function GraphSidebar(props: GraphSidebarProps) {
	const { selected, relations } = props;
	const [relation, setRelation] = useState<string | null>(null);
	const [direction, setDirection] = useState<string>("BOTH");
	const chosenRelation = relation ?? relations[0] ?? null;

	return (
		<ScrollArea
			w={260}
			h="100%"
			type="auto"
		>
			<Stack
				gap="sm"
				p="sm"
			>
				<Group gap="xs">
					<Badge variant="light">{props.records} records</Badge>
					<Badge variant="light">{props.edges} edges</Badge>
					<Badge
						variant="light"
						color="slate"
					>
						{props.stray} stray
					</Badge>
				</Group>
				<Checkbox
					label="Stray records"
					description="Records no edge of this result reaches"
					checked={props.showStray}
					onChange={(event) => props.onShowStray(event.currentTarget.checked)}
				/>
				<Checkbox
					label="Straight edges"
					description="Draw relations as straight lines, not curves"
					checked={props.straightEdges}
					onChange={(event) => props.onStraightEdges(event.currentTarget.checked)}
				/>
				<Divider label="Kinds" />
				{props.kinds.map((group) => {
					const kind = group.label;
					return (
						<Checkbox
							key={group.id}
							checked={!props.hiddenKinds.includes(kind)}
							onChange={() => props.onToggleKind(kind)}
							color={group.palette ?? "slate"}
							label={
								<Group
									gap={6}
									wrap="nowrap"
								>
									<Box
										w={9}
										h={9}
										bg={group.palette ? `${group.palette}.6` : "slate.4"}
										style={{ borderRadius: "50%" }}
									/>
									<Text
										fz="sm"
										truncate
									>
										{kind}
									</Text>
								</Group>
							}
						/>
					);
				})}
				{props.relationKinds.length > 0 && <Divider label="Relations" />}
				{props.relationKinds.map(({ kind, count }) => (
					<Checkbox
						key={kind}
						checked={!props.hiddenRelations.includes(kind)}
						onChange={() => props.onToggleRelation(kind)}
						label={
							<Group
								gap={6}
								wrap="nowrap"
							>
								<Icon
									path={iconRelation}
									size="sm"
								/>
								<Text
									fz="sm"
									truncate
								>
									{kind}
								</Text>
								<Text
									fz="xs"
									c="slate"
								>
									{count}
								</Text>
							</Group>
						}
					/>
				))}
				<Button
					size="xs"
					variant="light"
					onClick={props.onConfigureLabels}
				>
					Configure labels
				</Button>
				<Button
					size="xs"
					variant="subtle"
					leftSection={<Icon path={iconReset} />}
					onClick={props.onReset}
				>
					Reset to the result
				</Button>
				<Divider label="Chosen record" />
				{selected ? (
					<Stack gap="xs">
						<Text
							fz="sm"
							fw={600}
							truncate
							title={selected.id}
						>
							{selected.label}
						</Text>
						<Text
							fz="xs"
							c="slate"
							ff="monospace"
							truncate
							title={selected.id}
						>
							{selected.id}
						</Text>
						<Button
							size="xs"
							variant="light"
							leftSection={<Icon path={iconSearch} />}
							onClick={props.onInspect}
						>
							Inspect
						</Button>
						<Select
							size="xs"
							label="Expand along"
							data={relations}
							value={chosenRelation}
							onChange={setRelation}
							leftSection={<Icon path={iconRelation} />}
							placeholder={
								relations.length ? undefined : "The schema lists no relations"
							}
							disabled={relations.length === 0}
						/>
						<Select
							size="xs"
							data={DIRECTIONS}
							value={direction}
							onChange={(value) => setDirection(value ?? "BOTH")}
							allowDeselect={false}
						/>
						<Button
							size="xs"
							variant="light"
							leftSection={<Icon path={iconPlus} />}
							loading={props.expanding}
							disabled={!chosenRelation}
							onClick={() =>
								chosenRelation &&
								props.onExpand(chosenRelation, direction as ExpandDirection)
							}
						>
							Expand one step
						</Button>
						<Button
							size="xs"
							variant="subtle"
							color="slate"
							leftSection={<Icon path={iconEyeOff} />}
							onClick={props.onHide}
						>
							Hide it
						</Button>
					</Stack>
				) : (
					<Text
						fz="sm"
						c="slate"
					>
						Click a record in the graph to inspect it, expand it along a relation, or
						hide it.
					</Text>
				)}
			</Stack>
		</ScrollArea>
	);
}
