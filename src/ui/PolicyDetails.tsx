import { Code } from "@mantine/core";

/** The exact policy evidence a view was given, folded away until asked for. */
export function PolicyDetails({
	value,
	label = "Policy evidence",
}: {
	value: unknown;
	label?: string;
}) {
	return (
		<details>
			<summary>{label}</summary>
			<Code block>{JSON.stringify(value, null, 2)}</Code>
		</details>
	);
}
