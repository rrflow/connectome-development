import { Badge, Box, Table, Text, TextInput } from "@mantine/core";
import { type ReactNode, useState } from "react";
import { RecordRelations } from "~/project/inspector/RecordRelations";
import { type RecordSession, useRecordRead } from "~/project/inspector/useRecordRead";
import { retire, type TableDeclaration, writeFamily } from "~/rrflow/client/mutations";
import { plainRow } from "~/rrflow/client/query-values";
import { parseReference, type RecordReference, referenceKey } from "~/rrflow/client/references";
import { describeRrdError } from "~/rrflow/runtime";
import type { RrdQueryValue } from "~/rrflow/session";
import {
	iconArrowLeftFat,
	iconCopy,
	iconDelete,
	iconEdit,
	iconQuery,
	iconRefresh,
} from "~/shared/assets/icons";
import { formatTime } from "~/shared/lib/format";
import { plural } from "~/shared/lib/text";
import { ChangeModal } from "~/shared/ui/change/ChangeModal";
import { useChange } from "~/shared/ui/change/useChange";
import { ActionButton } from "~/shared/ui/controls/ActionButton";
import { useEventSubscription } from "~/shared/ui/hooks/event-bus";
import { Icon } from "~/shared/ui/icon/Icon";
import { InspectorObject } from "~/shared/ui/inspector/InspectorObject";
import { InspectorPanel } from "~/shared/ui/inspector/InspectorPanel";
import { useInspector } from "~/shared/ui/inspector/store";
import { copyText } from "~/shared/ui/notices/copy";
import { TIME_COLUMNS } from "~/shared/ui/table/columns";
import { ValueCell } from "~/shared/ui/table/ValueCell";
import { Label } from "~/shared/ui/text/Label";
import { RecordsChangedEvent } from "~/shell/intents/events";

/** The address of the record on screen, where another can be typed. */
function Address({ address, missing }: { address: string; missing: boolean }) {
	const [typed, setTyped] = useState(address);
	const wanted = typed.trim();
	const go = () => {
		if (wanted !== address) useInspector.getState().inspect(wanted);
	};
	return (
		<TextInput
			aria-label="Record to inspect"
			variant="filled"
			mr={32}
			spellCheck={false}
			value={typed}
			error={missing || parseReference(wanted) === null}
			onChange={(event) => setTyped(event.currentTarget.value)}
			onBlur={go}
			onKeyDown={(event) => event.key === "Enter" && go()}
			styles={{
				input: { fontFamily: "var(--mantine-font-family-monospace)", fontSize: 14 },
			}}
		/>
	);
}

/** Every field of the record with its value; a time is written as one, with its number on hover. */
const Fields = ({ fields }: { fields: [string, RrdQueryValue][] }) => (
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
							{TIME_COLUMNS.includes(name) && value.type === "unsigned" ? (
								<Text
									span
									fz="sm"
									title={value.value}
								>
									{formatTime(Number(value.value))}
								</Text>
							) : (
								<ValueCell
									value={value}
									onOpen={useInspector.getState().inspect}
								/>
							)}
						</Table.Td>
					</Table.Tr>
				))}
			</Table.Tbody>
		</Table>
	</Box>
);

export interface RecordInspectorProps extends RecordSession {
	tables: TableDeclaration[];
	/** Opens this record's read in a new Query view tab. */
	onQuery: (reference: RecordReference) => void;
}

/**
 * The record the inspector shows, read from the engine as it holds it now: its
 * fields, the relations that reach it and leave it, and what can be done with
 * it.
 */
export function RecordInspector(props: RecordInspectorProps) {
	const { client, sessionKey, tables, onQuery } = props;
	const { history, opened, back, edit } = useInspector();
	const change = useChange(client);
	const [retiring, setRetiring] = useState(false);

	const named = history.at(-1) ?? null;
	const table = tables.find(({ name }) => name === named?.kind);
	// `kind:id` does not say that it names a relation; its table does.
	const target: RecordReference | null =
		named && table?.model === "graph_relation" ? { ...named, family: "relation" } : named;
	const read = useRecordRead({ client, sessionKey }, target);
	useEventSubscription(RecordsChangedEvent, () => {
		if (target) void read.refetch();
	});
	if (!target) return null;

	const { kind, id, family } = target;
	const address = referenceKey(target);
	const row = read.data?.rows[0];
	const fields = row ? Object.entries(row.typed) : [];

	let plain: ReactNode = <Text c="slate">Reading it from the engine.</Text>;
	if (read.isError) plain = <Text c="red">{describeRrdError(read.error)}</Text>;
	else if (row) {
		plain = (
			<>
				{id} is a {kind} {family} with {fields.length} {plural(fields.length, "field")}, as
				the engine holds it now. This version has held since{" "}
				{formatTime(Number(row.values.valid_from))}.
			</>
		);
	} else if (read.data) {
		plain = (
			<Text c="red">
				The engine holds no {kind} {family} {id} now.
			</Text>
		);
	}

	const startRetiring = () => {
		if (!table) return;
		setRetiring(true);
		void change.propose([retire(table.model, { kind, id }, Date.now())]);
	};

	return (
		<InspectorPanel key={opened}>
			<Address
				key={address}
				address={address}
				missing={read.isSuccess && !row}
			/>
			<InspectorObject
				kind={
					<>
						<Badge variant="light">{kind}</Badge>
						{family === "relation" && (
							<Badge
								variant="filled"
								color="obsidian"
								title="This record is a relation between two records"
							>
								Relation
							</Badge>
						)}
					</>
				}
				title={id}
				identity={row?.identity ?? `${family}:${address}`}
				actions={
					<>
						{history.length > 1 && (
							<ActionButton
								label="Go back"
								onClick={back}
							>
								<Icon path={iconArrowLeftFat} />
							</ActionButton>
						)}
						<ActionButton
							label="Read it again"
							loading={read.isFetching}
							onClick={() => void read.refetch()}
						>
							<Icon path={iconRefresh} />
						</ActionButton>
						<ActionButton
							label="Edit record"
							disabled={!row || !table || !writeFamily(table.model)}
							onClick={() => edit(target)}
						>
							<Icon path={iconEdit} />
						</ActionButton>
						<ActionButton
							label="Retire record"
							color="pink.7"
							disabled={!row || !table}
							onClick={startRetiring}
						>
							<Icon path={iconDelete} />
						</ActionButton>
						<ActionButton
							label="Copy record ID"
							onClick={() => void copyText(address, "Record ID", address)}
						>
							<Icon path={iconCopy} />
						</ActionButton>
						<ActionButton
							label="Query this record"
							onClick={() => onQuery(target)}
						>
							<Icon path={iconQuery} />
						</ActionButton>
					</>
				}
				plain={plain}
				details={<Fields fields={fields} />}
				raw={row ? plainRow(row) : null}
				links={
					row && (
						<RecordRelations
							client={client}
							sessionKey={sessionKey}
							target={target}
							row={row}
							tables={tables}
						/>
					)
				}
			/>
			<ChangeModal
				opened={retiring}
				title="Retire record"
				description={
					<>
						Retiring {address} ends it from now. Its earlier versions stay in the
						engram's history and can still be read at an earlier valid time.
					</>
				}
				change={change}
				commitLabel="Retire"
				onClose={() => setRetiring(false)}
			/>
		</InspectorPanel>
	);
}
