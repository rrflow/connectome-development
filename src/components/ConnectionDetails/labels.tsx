import { TagsInput } from "@mantine/core";
import { Updater } from "use-immer";
import { Connection } from "~/shared/types";
import { useConnectionLabels } from "~/shell/connections/connections";

export interface ConnectionLabelsDetailsProps {
	value: Connection;
	onChange: Updater<Connection>;
}

export function ConnectionLabelsDetails({ value, onChange }: ConnectionLabelsDetailsProps) {
	const labels = useConnectionLabels();

	return (
		<TagsInput
			maw={500}
			data={labels}
			value={value.labels ?? []}
			onChange={(value) =>
				onChange((draft) => {
					draft.labels = value;
				})
			}
			placeholder="Add labels (optional)"
		/>
	);
}
