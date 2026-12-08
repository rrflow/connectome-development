import {
	Alert,
	Badge,
	Button,
	Code,
	Group,
	Loader,
	Modal,
	Stack,
	Table,
	Text,
	TextInput,
} from "@mantine/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { describeRrdError } from "~/rrflow/runtime";
import type { RrdQueryProgramResult, RrdSessionClient } from "~/rrflow/session";
import { Section } from "~/shared/ui/Section";
import { RecordsChangedEvent } from "~/shared/util/platform/global-events";
import { draftFromTable, dropStatement, emptyDraft, programText, type TableDraft } from "./program";
import { TableEditor } from "./table-editor";

interface Editing {
	original: TableDraft | null;
	draft: TableDraft;
}

/**
 * Creates, edits and drops tables with rrflowQL `TABLE` and `DROP TABLE`
 * programs. Each save is one program the engine commits or refuses whole,
 * after checking the new definition against the rows the table holds.
 */
export function TableDesigner({
	client,
	sessionKey,
	initial,
}: {
	client: RrdSessionClient;
	sessionKey: string;
	/** A table to open in the editor once the schema is read, when it can be edited. */
	initial?: string;
}) {
	const queries = useQueryClient();
	const schema = useQuery({
		queryKey: ["rrd-schema", sessionKey],
		queryFn: () => client.schema(),
		retry: false,
	});
	const [editing, setEditing] = useState<Editing | null>(null);
	const [dropping, setDropping] = useState<string | null>(null);
	const [confirm, setConfirm] = useState("");
	const [last, setLast] = useState<RrdQueryProgramResult | null>(null);
	const tables = useMemo(() => schema.data?.tables ?? [], [schema.data]);
	const names = useMemo(() => tables.map((table) => table.name), [tables]);
	const [opened, setOpened] = useState<string | undefined>();
	useEffect(() => {
		if (!initial || opened === initial) return;
		const table = tables.find((entry) => entry.name === initial);
		const restated = table && draftFromTable(table);
		if (!restated?.draft) return;
		setOpened(initial);
		setEditing({ original: restated.draft, draft: structuredClone(restated.draft) });
	}, [initial, opened, tables]);
	const changed = (result: RrdQueryProgramResult) => {
		setLast(result);
		void queries.invalidateQueries({ queryKey: ["rrd-schema", sessionKey] });
		RecordsChangedEvent.dispatch(null);
	};
	const drop = useMutation({
		mutationFn: (name: string) =>
			client.queryProgram(programText([dropStatement(name)], "COMMIT")),
		onSuccess: (result) => {
			setDropping(null);
			setConfirm("");
			if (result.state === "committed") changed(result);
		},
	});

	if (schema.isPending) return <Loader />;
	if (schema.isError) return <Alert color="red">{describeRrdError(schema.error)}</Alert>;

	return (
		<Stack gap="xl">
			<Section
				title="Tables"
				description="Each change is one rrflowQL program the engine commits or refuses whole. A table holding a setting rrflowQL cannot state is shown with the reason and is not offered for editing, because saving would drop that setting."
				rightSection={
					<Button
						onClick={() => {
							setLast(null);
							setEditing({ original: null, draft: emptyDraft() });
						}}
					>
						New table
					</Button>
				}
			>
				{schema.data.truncated && (
					<Alert color="yellow">The engine returned the first 256 tables only.</Alert>
				)}
				{last && (
					<Alert color="green">
						Committed <Code>{last.canonical_program}</Code>
					</Alert>
				)}
				<Table>
					<Table.Thead>
						<Table.Tr>
							<Table.Th>Table</Table.Th>
							<Table.Th>Model</Table.Th>
							<Table.Th>Edit</Table.Th>
						</Table.Tr>
					</Table.Thead>
					<Table.Tbody>
						{tables.map((table) => {
							const restated = draftFromTable(table);
							return (
								<Table.Tr key={table.name}>
									<Table.Td>{table.name}</Table.Td>
									<Table.Td>
										<Badge variant="light">{table.model}</Badge>
									</Table.Td>
									<Table.Td>
										{restated.draft ? (
											<Group gap="xs">
												<Button
													size="xs"
													variant="light"
													onClick={() => {
														setLast(null);
														setEditing({
															original: restated.draft,
															draft: structuredClone(restated.draft),
														});
													}}
												>
													Edit
												</Button>
												<Button
													size="xs"
													variant="subtle"
													color="red"
													onClick={() => setDropping(table.name)}
												>
													Drop
												</Button>
											</Group>
										) : (
											<Text
												size="sm"
												c="dimmed"
											>
												Not editable here: {restated.unsupported.join("; ")}
												.
											</Text>
										)}
									</Table.Td>
								</Table.Tr>
							);
						})}
					</Table.Tbody>
				</Table>
			</Section>
			{editing && (
				<Section title={editing.original ? `Edit ${editing.original.name}` : "New table"}>
					<TableEditor
						client={client}
						original={editing.original}
						draft={editing.draft}
						tableNames={names}
						onChange={(draft) => setEditing({ ...editing, draft })}
						onClose={() => setEditing(null)}
						onSaved={(result) => {
							setEditing(null);
							changed(result);
						}}
					/>
				</Section>
			)}
			<Modal
				opened={dropping !== null}
				onClose={() => {
					setDropping(null);
					setConfirm("");
					drop.reset();
				}}
				title={`Drop table ${dropping ?? ""}`}
			>
				<Stack>
					<Text size="sm">
						The engine refuses to drop a table that still holds live rows. A relation
						that names this table keeps naming it.
					</Text>
					<TextInput
						label="Type the table name to drop it"
						value={confirm}
						onChange={(event) => setConfirm(event.currentTarget.value)}
					/>
					{drop.isError && (
						<Alert color="red">Nothing changed. {describeRrdError(drop.error)}</Alert>
					)}
					<Group justify="flex-end">
						<Button
							color="red"
							disabled={!dropping || confirm !== dropping}
							loading={drop.isPending}
							onClick={() => dropping && drop.mutate(dropping)}
						>
							Drop table
						</Button>
					</Group>
				</Stack>
			</Modal>
		</Stack>
	);
}
