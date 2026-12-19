import { Badge, Button, Group, NavLink, ScrollArea, Stack, Text, TextInput } from "@mantine/core";
import { useState } from "react";
import type { RrdFunction, RrdFunctions } from "~/rrflow/functions/catalogue";
import { formatCount } from "~/shared/lib/format";
import { matchingFunctions, RUNTIME_LABEL } from "../services/drafts";

export interface FunctionListProps {
	data: RrdFunctions;
	/** The function that is open. */
	opened: string | null;
	reading: boolean;
	onRefresh: () => void;
	onOpen: (entry: RrdFunction) => void;
	onNew: () => void;
}

/** Every function of the project, to search and open, and to write a new one. */
export function FunctionList(props: FunctionListProps) {
	const { data, opened, reading, onRefresh, onOpen, onNew } = props;
	const [search, setSearch] = useState("");
	const { functions } = data;
	const shown = matchingFunctions(functions, search);
	return (
		<Stack
			w={280}
			gap="sm"
		>
			<Group justify="space-between">
				<Text fw={700}>
					Functions{" "}
					<Badge
						variant="light"
						data-testid="function-count"
					>
						{formatCount(functions.length)}
					</Badge>
				</Text>
				<Button
					variant="subtle"
					size="compact-sm"
					loading={reading}
					onClick={onRefresh}
				>
					Refresh
				</Button>
			</Group>
			<TextInput
				aria-label="Search functions"
				placeholder="Search functions"
				value={search}
				onChange={(event) => setSearch(event.currentTarget.value)}
			/>
			<ScrollArea.Autosize mah={420}>
				{shown.map((entry) => (
					<NavLink
						key={entry.id}
						label={entry.id}
						description={
							entry.description ??
							`${RUNTIME_LABEL[entry.runtime]}, revision ${entry.revision}`
						}
						active={entry.id === opened}
						onClick={() => onOpen(entry)}
					/>
				))}
				{shown.length === 0 && (
					<Text
						fz="sm"
						c="slate"
						p="xs"
					>
						{functions.length === 0
							? "This project has no functions yet."
							: "No function has that name."}
					</Text>
				)}
			</ScrollArea.Autosize>
			<Button
				disabled={functions.length >= data.max_functions}
				onClick={onNew}
			>
				New function
			</Button>
			<Text
				fz="xs"
				c="slate"
			>
				Catalogue revision {data.revision}. The engine holds up to{" "}
				{formatCount(data.max_functions)} functions.
			</Text>
		</Stack>
	);
}
