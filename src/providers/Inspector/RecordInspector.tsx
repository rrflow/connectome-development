import { Badge, Box, Table, Text, TextInput } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ValueCell } from "~/components/DataTable/ValueCell";
import { retire, type TableDeclaration, writeFamily } from "~/rrflow/client/mutations";
import { plainRow } from "~/rrflow/client/query-values";
import { type RecordReference, referenceQuery } from "~/rrflow/client/references";
import { describeRrdError } from "~/rrflow/runtime";
import type { RrdSessionClient } from "~/rrflow/session";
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
import { showInfo } from "~/shared/ui/notices/notify";
import { Label } from "~/shared/ui/text/Label";
import { RecordsChangedEvent } from "~/shell/intents/events";
import { RecordRelations } from "./RecordRelations";
import { useInspector } from "./store";
import classes from "./style.module.scss";

/** Built-in times shown as dates; the exact number is on hover. */
const TIMES = new Set(["valid_from", "valid_to"]);

export interface RecordInspectorProps {
	client: RrdSessionClient;
	sessionKey: string;
	tables: TableDeclaration[];
	/** Opens this record's read in a new Query view tab. */
	onQuery: (reference: RecordReference) => void;
}

/**
 * The record the inspector shows, read from the engine as it holds it now: its
 * fields, the relations that reach it and leave it, and what can be done with
 * it. A relation opened as `kind:id` is read as a relation when its table is
 * one.
 */
export function RecordInspector({ client, sessionKey, tables, onQuery }: RecordInspectorProps) {
	const history = useInspector((state) => state.history);
	const opened = useInspector((state) => state.opened);
	const current = history.at(-1) ?? null;
	const table = current ? tables.find((entry) => entry.name === current.kind) : undefined;
	const target: RecordReference | null =
		current && table?.model === "graph_relation" ? { ...current, family: "relation" } : current;
	const key = target ? `${target.family}:${target.kind}:${target.id}` : "";
	const [address, setAddress] = useState("");
	const [retiring, setRetiring] = useState(false);
	const change = useChange(client);

	const read = useQuery({
		queryKey: ["inspector-record", sessionKey, key],
		enabled: target !== null,
		queryFn: () => {
			if (!target) throw new Error("no record is open");
			return client.query(referenceQuery(target));
		},
	});

	useEffect(() => {
		setAddress(key ? key.slice(key.indexOf(":") + 1) : "");
	}, [key]);
	useEventSubscription(RecordsChangedEvent, () => {
		if (target) read.refetch();
	});

	if (!target) return null;

	const row = read.data?.rows[0];
	const exists = row !== undefined;
	const noun = target.family;
	const fields = row ? Object.entries(row.typed) : [];
	const writable = table ? writeFamily(table.model) !== null : false;
	const jump = () => {
		const typed = address.trim();
		if (typed && typed !== `${target.kind}:${target.id}`)
			useInspector.getState().inspect(typed);
	};
	const copy = () => {
		navigator.clipboard.writeText(`${target.kind}:${target.id}`);
		showInfo({ title: "Record ID copied", subtitle: `${target.kind}:${target.id}` });
	};
	const startRetire = () => {
		if (!table) return;
		setRetiring(true);
		change.propose([retire(table.model, { kind: target.kind, id: target.id }, Date.now())]);
	};

	return (
		<InspectorPanel key={opened}>
			<TextInput
				aria-label="Record to inspect"
				value={address}
				onChange={(event) => setAddress(event.currentTarget.value)}
				onBlur={jump}
				onKeyDown={(event) => event.key === "Enter" && jump()}
				spellCheck={false}
				variant="filled"
				mr={32}
				error={read.isSuccess && !exists}
				classNames={{ input: classes.recordInput }}
			/>
			<InspectorObject
				kind={
					<>
						<Badge variant="light">{target.kind}</Badge>
						{target.family === "relation" && (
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
				title={target.id}
				identity={row?.identity ?? key}
				actions={
					<>
						{history.length > 1 && (
							<ActionButton
								label="Go back"
								onClick={useInspector.getState().back}
							>
								<Icon path={iconArrowLeftFat} />
							</ActionButton>
						)}
						<ActionButton
							label="Read it again"
							loading={read.isFetching}
							onClick={() => read.refetch()}
						>
							<Icon path={iconRefresh} />
						</ActionButton>
						<ActionButton
							label="Edit record"
							disabled={!exists || !writable}
							onClick={() => useInspector.getState().edit(target)}
						>
							<Icon path={iconEdit} />
						</ActionButton>
						<ActionButton
							label="Retire record"
							color="pink.7"
							disabled={!exists || !table}
							onClick={startRetire}
						>
							<Icon path={iconDelete} />
						</ActionButton>
						<ActionButton
							label="Copy record ID"
							onClick={copy}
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
				plain={
					read.isPending ? (
						<Text c="slate">Reading it from the engine.</Text>
					) : read.isError ? (
						<Text c="red">{describeRrdError(read.error)}</Text>
					) : row ? (
						<>
							{target.id} is a {target.kind} {noun} with {fields.length}{" "}
							{plural(fields.length, "field")}, as the engine holds it now. This
							version has held since {formatTime(Number(row.values.valid_from))}.
						</>
					) : (
						<Text c="red">
							The engine holds no {target.kind} {noun} {target.id} now.
						</Text>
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
											{TIMES.has(name) && value.type === "unsigned" ? (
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
				}
				raw={row ? plainRow(row) : null}
				links={
					exists && (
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
						Retiring {target.kind}:{target.id} ends it from now. Its earlier versions
						stay in the engram's history and can still be read at an earlier valid time.
					</>
				}
				change={change}
				commitLabel="Retire"
				onClose={() => setRetiring(false)}
			/>
		</InspectorPanel>
	);
}
