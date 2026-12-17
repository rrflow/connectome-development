import { ActionIcon, Code, CopyButton, Group, HoverCard, Text, Tooltip } from "@mantine/core";
import { plainValue, valueText } from "~/rrflow/client/query-values";
import { parseReference, type RecordReference } from "~/rrflow/client/references";
import type { RrdQueryValue } from "~/rrflow/session";
import { iconCheck, iconClose, iconCopy } from "~/shared/assets/icons";
import { Icon } from "~/shared/ui/icon/Icon";

/** A digest shows this many characters; the whole of it is on hover. */
const DIGEST_SHOWN = 12;

export interface ValueCellProps {
	value: RrdQueryValue | undefined;
	/** Opens a record a cell names. */
	onOpen: (reference: RecordReference) => void;
}

/** A whole number in grouped figures; every digit is kept, however wide. */
function grouped(digits: string): string {
	try {
		return BigInt(digits).toLocaleString();
	} catch {
		return digits;
	}
}

/**
 * One value as its type reads: null set apart and a missing value as a dash,
 * a bool as a check or a cross, whole numbers in grouped figures, a record
 * reference as a link, a digest shortened, and a list or map summarised with
 * the whole of it on hover.
 */
export function ValueCell({ value, onOpen }: ValueCellProps) {
	if (value === undefined) {
		return (
			<Text
				span
				fz="sm"
				c="obsidian"
				title="This row has no value here"
			>
				—
			</Text>
		);
	}
	switch (value.type) {
		case "null":
			return (
				<Text
					span
					fz="sm"
					c="obsidian"
					ff="monospace"
				>
					null
				</Text>
			);
		case "bool":
			return (
				<Icon
					path={value.value ? iconCheck : iconClose}
					color={value.value ? "green" : "pink.9"}
					title={String(value.value)}
				/>
			);
		case "integer":
		case "unsigned":
			return (
				<Text
					span
					fz="sm"
					title={String(value.value)}
				>
					{grouped(String(value.value))}
				</Text>
			);
		case "decimal":
			return (
				<Text
					span
					fz="sm"
				>
					{value.value}
				</Text>
			);
		case "digest":
			return (
				<Group
					gap={4}
					wrap="nowrap"
				>
					<Text
						span
						fz="sm"
						ff="monospace"
						title={value.value}
					>
						{value.value.slice(0, DIGEST_SHOWN)}…
					</Text>
					<CopyButton value={value.value}>
						{({ copied, copy }) => (
							<Tooltip label={copied ? "Copied" : "Copy the whole digest"}>
								<ActionIcon
									size="xs"
									variant="subtle"
									color={copied ? "green" : "slate"}
									aria-label="Copy the whole digest"
									onClick={(event) => {
										event.stopPropagation();
										copy();
									}}
								>
									<Icon
										path={copied ? iconCheck : iconCopy}
										size="sm"
									/>
								</ActionIcon>
							</Tooltip>
						)}
					</CopyButton>
				</Group>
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
