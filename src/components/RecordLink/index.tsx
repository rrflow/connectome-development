import { type BoxProps, type ElementProps, Group, Text } from "@mantine/core";
import type { MouseEvent } from "react";
import { useInspector } from "~/providers/Inspector/store";
import { parseReference, type RecordReference } from "~/rrflow/client/references";
import { iconArrowUpRight } from "~/shared/assets/icons";
import { Icon } from "~/shared/ui/icon/Icon";

export interface RecordLinkProps extends BoxProps, ElementProps<"div"> {
	/** The record, or the `kind:id` / `record:kind:id` text that names one. */
	value: RecordReference | string;
	withOpen?: boolean;
}

/** A record's `kind:id`, which opens the record in the inspector. */
export function RecordLink({ value, withOpen, ...rest }: RecordLinkProps) {
	const reference = typeof value === "string" ? parseReference(value) : value;
	const opens = withOpen !== false && reference !== null;

	const open = (event: MouseEvent) => {
		event.stopPropagation();
		if (opens && reference) useInspector.getState().inspect(reference);
	};

	return (
		<Group
			{...rest}
			wrap="nowrap"
			gap={0}
			ff="monospace"
			fz="sm"
			onClick={open}
			title={opens ? "Open this record in the inspector" : undefined}
			style={{ cursor: opens ? "pointer" : undefined }}
		>
			{reference ? (
				<>
					<Text
						span
						inherit
						c="violet.4"
					>
						{reference.kind}
					</Text>
					<Text
						span
						inherit
						c="slate"
					>
						:
					</Text>
					<Text
						span
						inherit
						c="rgb(0, 132, 255)"
					>
						{reference.id}
					</Text>
				</>
			) : (
				<Text
					span
					inherit
				>
					{String(value)}
				</Text>
			)}
			{opens && (
				<Icon
					path={iconArrowUpRight}
					c="rgb(0, 132, 255)"
				/>
			)}
		</Group>
	);
}
