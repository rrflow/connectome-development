import { Badge, Box, Button, Table, Text } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { Icon } from "~/components/Icon";
import { Label } from "~/components/Label";
import { plainRow, valueText } from "~/rrflow/client/query-values";
import { referenceQuery } from "~/rrflow/client/references";
import { describeRrdError } from "~/rrflow/runtime";
import { iconQuery } from "~/shared/assets/icons";
import { InspectorObject } from "~/shared/ui/inspector/InspectorObject";
import { InspectorPanel } from "~/shared/ui/inspector/InspectorPanel";
import { plural } from "~/shared/util/text/helpers";
import { useConfigStore } from "~/shell/stores/config";
import { useQueryWorkspace } from "../hooks/useQueryWorkspace";
import { useInspection } from "../state/inspection";

/** The record a result links to, read from the engine as it holds it now. */
export function RecordInspector() {
	const { client, sessionKey, connection } = useQueryWorkspace();
	const target = useInspection((state) => state.target);
	const opened = useInspection((state) => state.opened);
	const read = useQuery({
		queryKey: ["query-view-record", sessionKey, target?.family, target?.kind, target?.id],
		enabled: Boolean(client && target),
		queryFn: () => {
			if (!client || !target) throw new Error("nothing to read");
			return client.query(referenceQuery(target));
		},
	});

	if (!target) return null;

	const row = read.data?.rows[0];
	const fields = row ? Object.entries(row.typed) : [];
	const noun = target.family === "relation" ? "relation" : "record";
	const openInTab = () =>
		useConfigStore.getState().addQueryTab(connection, {
			type: "config",
			name: `${target.kind}:${target.id}`,
			query: `${referenceQuery(target)};\n`,
		});

	return (
		<InspectorPanel key={opened}>
			<InspectorObject
				kind={<Badge variant="light">{target.kind}</Badge>}
				title={target.id}
				identity={row?.identity ?? `${target.family}:${target.kind}:${target.id}`}
				actions={
					<Button
						size="xs"
						variant="subtle"
						leftSection={<Icon path={iconQuery} />}
						onClick={openInTab}
					>
						Read in a new tab
					</Button>
				}
				plain={
					read.isPending ? (
						<Text c="slate">Reading it from the engine.</Text>
					) : read.isError ? (
						<Text c="red">{describeRrdError(read.error)}</Text>
					) : row ? (
						<>
							{target.id} is a {target.kind} {noun} with {fields.length}{" "}
							{plural(fields.length, "field")}, as the engine holds it now.
						</>
					) : (
						<>
							The engine holds no {target.kind} {noun} {target.id} now.
						</>
					)
				}
				details={
					<Box>
						<Label>Fields</Label>
						<Table
							fz="sm"
							verticalSpacing={4}
						>
							<Table.Tbody>
								{fields.map(([name, value]) => (
									<Table.Tr key={name}>
										<Table.Td
											c="slate"
											w="32%"
											style={{ verticalAlign: "top" }}
										>
											{name}
										</Table.Td>
										<Table.Td style={{ wordBreak: "break-word" }}>
											{valueText(value)}
										</Table.Td>
									</Table.Tr>
								))}
							</Table.Tbody>
						</Table>
					</Box>
				}
				raw={row ? plainRow(row) : null}
			/>
		</InspectorPanel>
	);
}
