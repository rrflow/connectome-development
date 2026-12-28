import { Group, type GroupProps, Text } from "@mantine/core";
import { parseReference, type RecordReference } from "~/rrflow/client/references";
import { iconArrowUpRight } from "~/shared/assets/icons";
import { Icon } from "../icon/Icon";
import { useInspector } from "../inspector/store";

/** The blue a record's id has wherever it is written, as in the editor. */
const ID = "rgb(0, 132, 255)";

export interface RecordLinkProps extends GroupProps {
	/** The record, or the `kind:id` / `record:kind:id` text that names one. */
	value: RecordReference | string;
}

/** A record's `kind:id`, which opens the record in the inspector. Text that names none is shown as it is. */
export function RecordLink({ value, ...row }: RecordLinkProps) {
	const reference = typeof value === "string" ? parseReference(value) : value;
	const look = { wrap: "nowrap", gap: 0, ff: "monospace", fz: "sm" } as const;
	if (!reference) {
		return (
			<Group
				{...row}
				{...look}
			>
				{String(value)}
			</Group>
		);
	}
	const part = (text: string, c: string) => (
		<Text
			span
			inherit
			c={c}
		>
			{text}
		</Text>
	);
	return (
		<Group
			{...row}
			{...look}
			title="Open this record in the inspector"
			style={{ cursor: "pointer" }}
			onClick={(event) => {
				event.stopPropagation();
				useInspector.getState().inspect(reference);
			}}
		>
			{part(reference.kind, "violet.4")}
			{part(":", "slate")}
			{part(reference.id, ID)}
			<Icon
				path={iconArrowUpRight}
				c={ID}
			/>
		</Group>
	);
}
