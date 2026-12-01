import { Badge, Group, Paper, Stack, Table, Text } from "@mantine/core";
import type { RrdChangePreviewView, RrdMutationView } from "~/rrflow/session";
import { formatCount } from "~/shared/lib/format";
import { plural } from "~/shared/util/text/helpers";

/** Properties listed per write before the rest are counted. */
const SHOWN_PROPERTIES = 12;

const OPERATIONS: Record<string, { label: string; color: string }> = {
	put_record: { label: "Write record", color: "teal" },
	put_relation: { label: "Write relation", color: "teal" },
	put_geo: { label: "Write location", color: "teal" },
	retire_data: { label: "Retire", color: "orange" },
};

function MutationRow({ mutation }: { mutation: RrdMutationView }) {
	const operation = OPERATIONS[mutation.operation] ?? {
		label: mutation.operation,
		color: "slate",
	};
	const properties = Object.entries(mutation.properties);
	return (
		<Stack gap={4}>
			<Group
				gap="xs"
				wrap="nowrap"
			>
				<Badge
					variant="light"
					color={operation.color}
					style={{ flexShrink: 0 }}
				>
					{operation.label}
				</Badge>
				<Text
					ff="monospace"
					fz="sm"
					truncate
					title={mutation.target}
				>
					{mutation.target}
				</Text>
				{mutation.subject && (
					<Text
						fz="sm"
						c="slate"
						truncate
						title={mutation.subject}
					>
						{mutation.subject}
					</Text>
				)}
			</Group>
			{properties.length > 0 && (
				<Table
					fz="xs"
					verticalSpacing={2}
				>
					<Table.Tbody>
						{properties.slice(0, SHOWN_PROPERTIES).map(([name, value]) => (
							<Table.Tr key={name}>
								<Table.Td
									c="slate"
									w="32%"
								>
									{name}
								</Table.Td>
								<Table.Td style={{ wordBreak: "break-word" }}>{value}</Table.Td>
							</Table.Tr>
						))}
					</Table.Tbody>
				</Table>
			)}
			{properties.length > SHOWN_PROPERTIES && (
				<Text
					fz="xs"
					c="slate"
				>
					and {formatCount(properties.length - SHOWN_PROPERTIES)} more
				</Text>
			)}
		</Stack>
	);
}

/**
 * What a previewed change would write, before anything is written: each
 * mutation the engine accepted, and the digest and read stamp a commit is
 * held to.
 */
export function ChangePreview({ preview }: { preview: RrdChangePreviewView }) {
	const count = preview.mutations.length;
	return (
		<Paper
			p="sm"
			withBorder
		>
			<Stack gap="sm">
				<Text fw={600}>
					The engine accepted {formatCount(count)} {plural(count, "write")}; nothing is
					written until you commit.
				</Text>
				{preview.mutations.map((mutation, index) => (
					<MutationRow
						key={`${mutation.target}-${index}`}
						mutation={mutation}
					/>
				))}
				<Text
					fz="xs"
					c="slate"
				>
					Change {preview.operation_sha256.slice(0, 12)}, read at cursor{" "}
					{formatCount(preview.read_cursor)} and schema revision{" "}
					{formatCount(preview.prospective.schema_revision)}. A commit writes exactly this
					change.
				</Text>
			</Stack>
		</Paper>
	);
}
