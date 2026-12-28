import { Button, Center, Stack, Text } from "@mantine/core";
import { words } from "~/features/knowledge/table-list/entries";

export interface UnreadableProps {
	model: string;
	source: string | undefined;
	unregistered: boolean;
	onOpen: (path: string) => void;
}

/** Why no rows were read for a table, and where its contents can be seen instead. */
export function Unreadable({ model, source, unregistered, onOpen }: UnreadableProps) {
	const [text, view] =
		model === "vector"
			? [
					"This table holds vectors, which are read by similarity search rather than as rows. No rows were read here.",
					["knowledge/vectors", "Open Vectors"],
				]
			: model === "time_series"
				? [
						"This table holds measurements over time. They are read through the record they belong to, not by this table's name, so no rows were read here. The Schema view lets you choose that record.",
						["knowledge/models", "Open Schema"],
					]
				: [
						unregistered
							? `The project's schema does not register a ${source} source for this table, so its rows cannot be queried. No rows were read.`
							: source
								? "This table's name cannot be written in a row query, so no rows were read."
								: `Connectome has no row query for tables of the ${words(model)} model, so no rows were read.`,
						null,
					];
	return (
		<Center flex={1}>
			<Stack
				align="center"
				maw={520}
				gap="sm"
			>
				<Text ta="center">{text}</Text>
				{view && (
					<Button
						variant="light"
						size="xs"
						onClick={() => onOpen(view[0])}
					>
						{view[1]}
					</Button>
				)}
			</Stack>
		</Center>
	);
}
