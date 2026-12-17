import { Text } from "@mantine/core";

/** The first thing that keeps a connection from being saved, beside the button that would. */
export const ConnectionProblem = ({ problems }: { problems: string[] }) =>
	problems.length > 0 && (
		<Text
			fz="sm"
			c="red"
			role="status"
		>
			{problems[0]}
		</Text>
	);
