import { TagsInput } from "@mantine/core";
import { useConnectionLabels } from "./connections";
import type { ConnectionFieldsProps } from "./fields";

/** The labels a connection is found by; those other connections have are offered. */
export function LabelFields({ value, onChange }: ConnectionFieldsProps) {
	return (
		<TagsInput
			maw={500}
			aria-label="Labels"
			placeholder="Add labels (optional)"
			data={useConnectionLabels()}
			value={value.labels ?? []}
			onChange={(labels) =>
				onChange((draft) => {
					draft.labels = labels;
				})
			}
		/>
	);
}
