import { Code, HoverCard, Text } from "@mantine/core";
import { plainValue, valueText } from "~/rrflow/client/query-values";
import type { RrdQueryValue } from "~/rrflow/session";
import { parseReference, type RecordReference } from "../../services/references";

/** A digest shows this many characters; the whole of it is on hover. */
const DIGEST_SHOWN = 12;

export interface ResultCellProps {
	value: RrdQueryValue | undefined;
	/** Opens a record a cell names. */
	onOpen: (reference: RecordReference) => void;
}

/**
 * One value as its type reads: null set apart, numbers in figures, a record
 * reference as a link, a digest shortened, and a list or map summarised with
 * the whole of it on hover.
 */
export function ResultCell({ value, onOpen }: ResultCellProps) {
	if (value === undefined) return null;
	switch (value.type) {
		case "null":
			return (
				<Text
					span
					fz="sm"
					c="dimmed"
					fs="italic"
				>
					null
				</Text>
			);
		case "bool":
			return (
				<Text
					span
					fz="sm"
					c={value.value ? "teal" : "orange"}
				>
					{String(value.value)}
				</Text>
			);
		case "integer":
		case "unsigned":
		case "decimal":
			return (
				<Text
					span
					fz="sm"
					ff="monospace"
				>
					{value.value}
				</Text>
			);
		case "digest":
			return (
				<Text
					span
					fz="sm"
					ff="monospace"
					title={value.value}
				>
					{value.value.slice(0, DIGEST_SHOWN)}…
				</Text>
			);
		case "string": {
			const reference = parseReference(value.value);
			return reference ? (
				<Text
					span
					fz="sm"
					c="violet"
					td="underline"
					style={{ cursor: "pointer" }}
					title="Inspect this record"
					onClick={(event) => {
						event.stopPropagation();
						onOpen(reference);
					}}
				>
					{value.value}
				</Text>
			) : (
				<Text
					span
					fz="sm"
					title={value.value}
				>
					{value.value}
				</Text>
			);
		}
		default: {
			const size =
				value.type === "list" ? value.value.length : Object.keys(value.value).length;
			const noun =
				value.type === "list"
					? `${size} ${size === 1 ? "item" : "items"}`
					: `${size} ${size === 1 ? "field" : "fields"}`;
			return (
				<HoverCard
					width={360}
					withinPortal
				>
					<HoverCard.Target>
						<Text
							span
							fz="sm"
							c="slate"
							style={{ cursor: "help" }}
						>
							{value.type === "list" ? `[${noun}]` : `{${noun}}`} {valueText(value)}
						</Text>
					</HoverCard.Target>
					<HoverCard.Dropdown>
						<Code
							block
							mah={280}
							style={{ overflow: "auto" }}
						>
							{JSON.stringify(plainValue(value), null, 2)}
						</Code>
					</HoverCard.Dropdown>
				</HoverCard>
			);
		}
	}
}
