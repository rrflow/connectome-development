import { Alert, Button, Group, Modal, Radio, Select, Stack, Text, TextInput } from "@mantine/core";
import { useState } from "react";
import {
	bindingName,
	bindingProblem,
	tablesOf,
	WRITES,
	whenText,
	writeInto,
} from "~/rrflow/functions/bindings";
import type { FunctionBinding, WriteKind } from "~/rrflow/functions/catalogue";
import { describeRrdError } from "~/rrflow/runtime";
import { Form } from "~/shared/ui/controls/Form";
import { Explained } from "~/shared/ui/Explained";

/** What the writes are shown for: one function's, or those to one table. */
export type WritesOf = { function: string } | { table: { name: string; model: string } };

export type BindingDraft = Omit<FunctionBinding, "revision">;

interface DialogProps {
	of: WritesOf;
	/** The one being changed; none when a new one is made. */
	stored: FunctionBinding | undefined;
	/** The names of every function there is. */
	functions: string[];
	tables: { name: string; model: string }[];
	/** Every name that is taken. */
	taken: string[];
	error: unknown;
	saving: boolean;
	onSave: (binding: BindingDraft) => void;
	onClose: () => void;
}

/** The value of a Select for "every one of them"; no table has an empty name. */
const EVERY = "";

const HOW = (
	<>
		The function runs before the write is committed, in the same transaction. It is given{" "}
		<code>{"{ mutation, mutation_index, at_unix_ms }"}</code>. A record's field is at{" "}
		<code>input.mutation.properties.title.value</code>. If it fails, nothing is written. Writing
		then needs the permission to run functions, too.
	</>
);

function Editor(props: DialogProps) {
	const { of, stored, functions, tables, taken } = props;
	const table = "table" in of ? of.table : undefined;
	const [functionId, setFunctionId] = useState(
		stored?.function_id ?? ("function" in of ? of.function : ""),
	);
	const [mutation, setMutation] = useState<WriteKind>(
		stored?.mutation ?? (table && writeInto(table.model)) ?? "put_record",
	);
	const [kind, setKind] = useState<string | null>(stored ? stored.kind : (table?.name ?? null));
	const [tells, setTells] = useState(stored ? stored.event !== null : false);
	const [event, setEvent] = useState<string | null>(stored?.event ?? null);
	const [named, setNamed] = useState<string | undefined>(stored?.id);

	const others = taken.filter((name) => name !== stored?.id);
	const id = named ?? bindingName(functionId || "function", { mutation, kind }, others);
	const narrow = tablesOf(mutation, tables);
	const events = tablesOf("append_event", tables) ?? [];
	const problem = bindingProblem({ id, function_id: functionId }, tells, event, others);

	return (
		<Form
			onSubmit={() => {
				if (problem || props.saving) return;
				props.onSave({
					id,
					function_id: functionId,
					mutation,
					kind,
					event: tells ? event : null,
				});
			}}
		>
			<Stack>
				<Explained
					about="What it is given"
					help={HOW}
				>
					<Text fw={600}>{whenText({ mutation, kind })}</Text>
				</Explained>
				{!table && (
					<Group
						grow
						align="flex-start"
					>
						<Select
							label="When"
							data={WRITES.map(({ write, label }) => ({ value: write, label }))}
							value={mutation}
							allowDeselect={false}
							onChange={(next) => {
								if (!next) return;
								setMutation(next as WriteKind);
								setKind(null);
							}}
						/>
						{narrow && (
							<Select
								label="To the table"
								data={[
									{ value: EVERY, label: "Any of them" },
									...narrow.map((name) => ({ value: name, label: name })),
								]}
								value={kind ?? EVERY}
								allowDeselect={false}
								searchable
								onChange={(next) => setKind(next || null)}
							/>
						)}
					</Group>
				)}
				{!("function" in of) && (
					<Select
						label="Run the function"
						placeholder="Choose a function"
						data={functions}
						value={functionId || null}
						searchable
						onChange={(next) => setFunctionId(next ?? "")}
					/>
				)}
				<Radio.Group
					label="What its answer does"
					value={tells ? "tells" : "decides"}
					onChange={(next) => setTells(next === "tells")}
				>
					<Stack
						gap="xs"
						mt={4}
					>
						<Radio
							value="decides"
							label="Decides: it is written only if the answer is true"
						/>
						<Radio
							value="tells"
							label="Adds an event: the answer is written with it"
							description="An object of plain values, such as { title: 'First' }. A query cannot call a function that does this."
						/>
					</Stack>
				</Radio.Group>
				{tells && (
					<Select
						label="Write its events to"
						placeholder={events.length ? "Choose an event table" : undefined}
						error={
							events.length === 0
								? "This project has no event table. Create one first: TABLE name event (…)"
								: undefined
						}
						data={events}
						value={event}
						searchable
						onChange={setEvent}
					/>
				)}
				<TextInput
					label="Its name"
					description="What a refused write names."
					value={id}
					disabled={stored !== undefined}
					spellCheck={false}
					onChange={(change) => setNamed(change.currentTarget.value)}
				/>
				{props.error != null && (
					<Alert color="red">Nothing changed. {describeRrdError(props.error)}</Alert>
				)}
				<Group justify="flex-end">
					{problem && (
						<Text
							size="sm"
							c="dimmed"
						>
							{problem}
						</Text>
					)}
					<Button
						variant="default"
						onClick={props.onClose}
					>
						Cancel
					</Button>
					<Button
						type="submit"
						disabled={Boolean(problem)}
						loading={props.saving}
					>
						{stored ? "Save" : "Run it on writes"}
					</Button>
				</Group>
			</Stack>
		</Form>
	);
}

/** Chooses which writes run a function, and what its answer does to them. */
export const WriteFunctionDialog = ({ opened, ...props }: DialogProps & { opened: boolean }) => (
	<Modal
		opened={opened}
		onClose={props.onClose}
		title={props.stored ? props.stored.id : "Run a function on writes"}
		size="lg"
	>
		{opened && <Editor {...props} />}
	</Modal>
);
