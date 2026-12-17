import { Group, Indicator, Menu, Text } from "@mantine/core";
import type { MouseEvent } from "react";
import { iconCheck, iconReset, iconTune } from "~/shared/assets/icons";
import { ActionButton } from "~/shared/ui/controls/ActionButton";
import { Icon } from "~/shared/ui/icon/Icon";
import { type FilterMode, useConnectionLabels } from "~/shell/connections/connections";

export interface LabelSelection {
	chosen: string[];
	/** Whether a project needs one of the labels or all of them. */
	match: FilterMode;
	/** Whether what matches is shown, or hidden and the rest shown. */
	include: boolean;
}

export const NO_LABELS: LabelSelection = { chosen: [], match: "any", include: true };

/** Two choices of which one holds. */
const Choice = (props: { active: boolean; onChoose: () => void; children: string }) => (
	<Menu.Item
		aria-current={props.active || undefined}
		rightSection={props.active && <Icon path={iconCheck} />}
		onClick={props.onChoose}
	>
		{props.children}
	</Menu.Item>
);

export function LabelFilter(props: {
	value: LabelSelection;
	onChange: (value: LabelSelection) => void;
}) {
	const { value, onChange } = props;
	const known = useConnectionLabels();
	const filtering = value.chosen.length > 0;
	const change = (changes: Partial<LabelSelection>) => onChange({ ...value, ...changes });

	/** Adds or removes a label; with Ctrl or Cmd held it becomes the only one. */
	const toggle = (event: MouseEvent, label: string) => {
		if (event.ctrlKey || event.metaKey) return change({ chosen: [label] });
		change({
			chosen: value.chosen.includes(label)
				? value.chosen.filter((other) => other !== label)
				: [...value.chosen, label],
		});
	};

	return (
		<Menu closeOnItemClick={false}>
			<Menu.Target>
				<Indicator
					disabled={!filtering}
					size={14}
					label={value.chosen.length}
				>
					<ActionButton
						variant="subtle"
						color="obsidian"
						label="Filter connections"
					>
						<Icon path={iconTune} />
					</ActionButton>
				</Indicator>
			</Menu.Target>
			<Menu.Dropdown miw={220}>
				<Group justify="space-between">
					<Menu.Label py="xs">Labels</Menu.Label>
					{filtering && (
						<ActionButton
							size="sm"
							mr="xs"
							label="Reset filter"
							variant="subtle"
							onClick={() => change({ chosen: [] })}
						>
							<Icon path={iconReset} />
						</ActionButton>
					)}
				</Group>
				{known.length === 0 && (
					<Text
						maw={200}
						px="sm"
						pb="sm"
					>
						No labels available. Add labels to your connections to filter them here.
					</Text>
				)}
				{known.map((label) => (
					<Menu.Item
						key={label}
						rightSection={value.chosen.includes(label) && <Icon path={iconCheck} />}
						onClick={(event) => toggle(event, label)}
					>
						{label}
					</Menu.Item>
				))}
				{filtering && (
					<>
						<Menu.Divider />
						<Menu.Label mt="sm">Visibility</Menu.Label>
						<Choice
							active={value.include}
							onChoose={() => change({ include: true })}
						>
							Show matching items
						</Choice>
						<Choice
							active={!value.include}
							onChoose={() => change({ include: false })}
						>
							Hide matching items
						</Choice>
						<Menu.Divider />
						<Menu.Label mt="sm">Method</Menu.Label>
						<Choice
							active={value.match === "any"}
							onChoose={() => change({ match: "any" })}
						>
							Any selected label
						</Choice>
						<Choice
							active={value.match === "all"}
							onChoose={() => change({ match: "all" })}
						>
							All selected labels
						</Choice>
					</>
				)}
			</Menu.Dropdown>
		</Menu>
	);
}
