import {
	Accordion,
	Alert,
	Badge,
	Button,
	Checkbox,
	Code,
	CopyButton,
	Group,
	List,
	MultiSelect,
	NumberInput,
	Select,
	Stack,
	Table,
	Text,
	TextInput,
} from "@mantine/core";
import { useMutation } from "@tanstack/react-query";
import { programText } from "~/rrflow/client/schema-program";
import { describeRrdError } from "~/rrflow/runtime";
import type { RrdQueryProgramResult, RrdSessionClient } from "~/rrflow/session";
import type { DesignerPanel } from "~/shell/config/model/config";
import { useConfigStore } from "~/shell/stores/config";
import {
	draftChanged,
	draftProblems,
	emptyDraft,
	FIELD_TYPES,
	type FieldDraft,
	type FieldType,
	isRelation,
	liveRowChecks,
	TABLE_MODELS,
	type TableDraft,
	type TableModel,
	tableStatement,
} from "./program";

export interface TableEditorProps {
	client: RrdSessionClient;
	/** The table as the engine holds it, or null for a new table. */
	original: TableDraft | null;
	draft: TableDraft;
	/** Every table name in the schema, for a relation's ends. */
	tableNames: string[];
	onChange: (draft: TableDraft) => void;
	/** Asked to close; the designer confirms first when the draft holds unsaved changes. */
	onClose: () => void;
	onSaved: (result: RrdQueryProgramResult) => void;
}

const NEW_FIELD: FieldDraft = { name: "", type: "string", required: false, unique: false };

function count(value: string | number): number | null {
	return value === "" ? null : Number(value);
}

/**
 * One table's definition as an rrflowQL `TABLE` statement. "Check" sends the
 * program with `CANCEL`, so the engine parses it and nothing changes; "Save"
 * sends it with `COMMIT`, and the engine then checks it against live rows.
 */
export function TableEditor({
	client,
	original,
	draft,
	tableNames,
	onChange,
	onClose,
	onSaved,
}: TableEditorProps) {
	const relation = isRelation(draft);
	const panels = useConfigStore((state) => state.openDesignerPanels);
	const problems = draftProblems(draft, tableNames);
	const statement = tableStatement(draft);
	const checks = liveRowChecks(original, draft);
	const changed = draftChanged(original, draft);
	const check = useMutation({
		mutationFn: (text: string) => client.queryProgram(programText([text], "CANCEL")),
	});
	const save = useMutation({
		mutationFn: (text: string) => client.queryProgram(programText([text], "COMMIT")),
		onSuccess: (result) => {
			if (result.state === "committed") onSaved(result);
		},
	});
	const setField = (index: number, change: Partial<FieldDraft>) =>
		onChange({
			...draft,
			fields: draft.fields.map((field, at) =>
				at === index ? { ...field, ...change } : field,
			),
		});
	const blocked = problems.length > 0 || check.isPending || save.isPending;
	// A result speaks only for the statement it was sent for.
	const checked = check.variables === statement;
	const saved = save.variables === statement;

	const revert = () => {
		check.reset();
		save.reset();
		onChange(structuredClone(original ?? emptyDraft()));
	};

	return (
		<Stack>
			<Group gap="xs">
				<Text fw={700}>{draft.name || "Unnamed table"}</Text>
				{draft.name && (
					<CopyButton value={draft.name}>
						{({ copied, copy }) => (
							<Button
								size="compact-xs"
								variant="subtle"
								onClick={copy}
							>
								{copied ? "Copied" : "Copy name"}
							</Button>
						)}
					</CopyButton>
				)}
				<Badge
					variant="light"
					color={changed ? "yellow" : "gray"}
				>
					{changed ? "Unsaved changes" : original ? "Same as the engine" : "Empty"}
				</Badge>
				{problems.length > 0 && (
					<Badge
						variant="light"
						color="red"
					>
						{problems.length === 1 ? "1 problem" : `${problems.length} problems`}
					</Badge>
				)}
			</Group>
			<Accordion
				multiple
				variant="separated"
				value={panels}
				onChange={(open) =>
					useConfigStore.getState().setOpenDesignerPanels(open as DesignerPanel[])
				}
			>
				<Accordion.Item value="general">
					<Accordion.Control>General</Accordion.Control>
					<Accordion.Panel>
						<Group grow>
							<TextInput
								label="Table name"
								value={draft.name}
								disabled={original !== null}
								onChange={(event) =>
									onChange({ ...draft, name: event.currentTarget.value })
								}
							/>
							<Select
								label="Model"
								data={[...TABLE_MODELS]}
								value={draft.model}
								disabled={original !== null}
								allowDeselect={false}
								onChange={(value) =>
									value && onChange({ ...draft, model: value as TableModel })
								}
							/>
						</Group>
						{relation && (
							<Group
								grow
								align="flex-start"
							>
								<MultiSelect
									label="From tables"
									data={tableNames}
									value={draft.from}
									onChange={(from) => onChange({ ...draft, from })}
								/>
								<MultiSelect
									label="To tables"
									data={tableNames}
									value={draft.to}
									onChange={(to) => onChange({ ...draft, to })}
								/>
								<NumberInput
									label="Max out per start"
									min={1}
									value={draft.maxOut ?? ""}
									onChange={(value) =>
										onChange({ ...draft, maxOut: count(value) })
									}
								/>
								<NumberInput
									label="Max in per end"
									min={1}
									value={draft.maxIn ?? ""}
									onChange={(value) =>
										onChange({ ...draft, maxIn: count(value) })
									}
								/>
							</Group>
						)}
					</Accordion.Panel>
				</Accordion.Item>
				<Accordion.Item value="fields">
					<Accordion.Control>Fields ({draft.fields.length})</Accordion.Control>
					<Accordion.Panel>
						<Table>
							<Table.Thead>
								<Table.Tr>
									<Table.Th>Field</Table.Th>
									<Table.Th>Type</Table.Th>
									<Table.Th>Required</Table.Th>
									<Table.Th>Unique</Table.Th>
									<Table.Th />
								</Table.Tr>
							</Table.Thead>
							<Table.Tbody>
								{draft.fields.map((field, index) => (
									<Table.Tr key={index}>
										<Table.Td>
											<TextInput
												aria-label="Field name"
												value={field.name}
												onChange={(event) =>
													setField(index, {
														name: event.currentTarget.value,
													})
												}
											/>
										</Table.Td>
										<Table.Td>
											<Select
												aria-label="Field type"
												data={[...FIELD_TYPES]}
												value={field.type}
												allowDeselect={false}
												onChange={(value) =>
													value &&
													setField(index, { type: value as FieldType })
												}
											/>
										</Table.Td>
										<Table.Td>
											<Checkbox
												aria-label="Required"
												checked={field.required}
												onChange={(event) =>
													setField(index, {
														required: event.currentTarget.checked,
													})
												}
											/>
										</Table.Td>
										<Table.Td>
											<Checkbox
												aria-label="Unique"
												disabled={relation}
												checked={field.unique && !relation}
												onChange={(event) =>
													setField(index, {
														unique: event.currentTarget.checked,
													})
												}
											/>
										</Table.Td>
										<Table.Td>
											<Button
												variant="subtle"
												color="red"
												size="xs"
												onClick={() =>
													onChange({
														...draft,
														fields: draft.fields.filter(
															(_, at) => at !== index,
														),
													})
												}
											>
												Remove
											</Button>
										</Table.Td>
									</Table.Tr>
								))}
							</Table.Tbody>
						</Table>
						<Group>
							<Button
								variant="light"
								size="xs"
								onClick={() =>
									onChange({
										...draft,
										fields: [...draft.fields, { ...NEW_FIELD }],
									})
								}
							>
								Add field
							</Button>
							<Checkbox
								label="Accept fields this table does not declare"
								checked={draft.open}
								onChange={(event) =>
									onChange({ ...draft, open: event.currentTarget.checked })
								}
							/>
							{relation && (
								<Checkbox
									label="At most one edge per start and end pair"
									checked={draft.uniquePair}
									onChange={(event) =>
										onChange({
											...draft,
											uniquePair: event.currentTarget.checked,
										})
									}
								/>
							)}
						</Group>
					</Accordion.Panel>
				</Accordion.Item>
				<Accordion.Item value="statement">
					<Accordion.Control>The statement sent</Accordion.Control>
					<Accordion.Panel>
						<Code block>{statement}</Code>
					</Accordion.Panel>
				</Accordion.Item>
			</Accordion>
			{problems.length > 0 && (
				<Alert color="yellow">
					<List size="sm">
						{problems.map((problem) => (
							<List.Item key={problem}>{problem}</List.Item>
						))}
					</List>
				</Alert>
			)}
			{checks.length > 0 && (
				<Alert color="blue">
					On save the engine checks the rows this table already holds: {checks.join("; ")}
					. If any row does not fit, nothing changes.
				</Alert>
			)}
			{checked && check.isSuccess && (
				<Alert color="green">
					The engine read the program as <Code>{check.data.canonical_program}</Code> and
					cancelled it. It checks live rows only on save.
				</Alert>
			)}
			{checked && check.isError && <Alert color="red">{describeRrdError(check.error)}</Alert>}
			{saved && save.isError && (
				<Alert color="red">Nothing changed. {describeRrdError(save.error)}</Alert>
			)}
			<Group justify="flex-end">
				<Button
					variant="default"
					onClick={onClose}
				>
					Close
				</Button>
				<Button
					variant="default"
					disabled={!changed || save.isPending}
					onClick={revert}
				>
					{original ? "Revert" : "Clear"}
				</Button>
				<Button
					variant="light"
					disabled={blocked}
					loading={check.isPending}
					onClick={() => check.mutate(statement)}
				>
					Check
				</Button>
				<Button
					disabled={blocked || (original !== null && !changed)}
					loading={save.isPending}
					onClick={() => save.mutate(statement)}
				>
					{original ? "Save table" : "Create table"}
				</Button>
			</Group>
		</Stack>
	);
}
