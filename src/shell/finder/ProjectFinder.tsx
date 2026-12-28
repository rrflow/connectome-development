import { Button, Group, ScrollArea, Stack, Text } from "@mantine/core";
import { useState } from "react";
import { useConnectionNavigator } from "~/navigation/useConnectionNavigator";
import { useAbsoluteLocation } from "~/navigation/useLocation";
import { projectGroups } from "~/rrflow/projects/project-manager";
import { iconServer } from "~/shared/assets/icons";
import { USER_ICONS } from "~/shared/assets/user-icons";
import { useIntent } from "~/shared/intents/useIntent";
import { projectOfPath } from "~/shared/lib/project-path";
import { useConnectionLabels, useFoundConnections } from "~/shell/connections/connections";
import { Finder, FinderRow, NothingFound } from "./Finder";
import { useFinderSelection } from "./navigation";
import classes from "./style.module.scss";

/** Opens a saved project or connection, found by name or address, or by label. */
export function ProjectFinder() {
	const [opened, setOpened] = useState(false);
	const [search, setSearch] = useState("");
	const [label, setLabel] = useState<string>();
	const [path] = useAbsoluteLocation();
	const open = projectOfPath(path) ?? undefined;
	const navigate = useConnectionNavigator();
	const labels = useConnectionLabels();
	const found = useFoundConnections({
		search,
		labels: label ? [label] : undefined,
	});

	const groups = projectGroups(found);

	const choose = ({ id }: { id: string }) => {
		navigate(id);
		setOpened(false);
	};
	const { selected, onKeyDown } = useFinderSelection(
		groups.flatMap((group) => group.entries),
		choose,
		open,
	);

	useIntent("open-connections", (payload) => {
		if (payload.search) setSearch(payload.search);
		setOpened(true);
	});

	return (
		<Finder
			opened={opened}
			title="Connections"
			icon={iconServer}
			placeholder="Search for connections..."
			search={search}
			onSearch={setSearch}
			onKeyDown={onKeyDown}
			onClose={() => setOpened(false)}
		>
			<Stack
				gap="xl"
				p="lg"
			>
				{labels.length > 0 && (
					<ScrollArea
						scrollbars="x"
						type="scroll"
					>
						<Group
							gap={6}
							pb="sm"
							wrap="nowrap"
						>
							{[undefined, ...labels].map((option) => (
								<Button
									key={option ?? ""}
									size="xs"
									color="obsidian"
									className={classes.label}
									aria-pressed={option === label}
									variant={option === label ? "filled" : "subtle"}
									onClick={() => setLabel(option)}
								>
									{option ?? "All connections"}
								</Button>
							))}
						</Group>
					</ScrollArea>
				)}
				{groups.length === 0 && <NothingFound>No connections found</NothingFound>}
				{groups.map(({ group, entries }) => (
					<Stack
						key={group}
						gap="xs"
					>
						<Text
							fz="xl"
							fw={500}
							c="bright"
						>
							{group}
						</Text>
						{entries.map((entry) => (
							<FinderRow
								key={entry.id}
								id={entry.id}
								icon={USER_ICONS[entry.icon ?? 0]}
								isActive={entry.id === open}
								selected={entry.id === selected}
								onClick={() => choose(entry)}
							>
								<Text truncate>{entry.name}</Text>
							</FinderRow>
						))}
					</Stack>
				))}
			</Stack>
		</Finder>
	);
}
