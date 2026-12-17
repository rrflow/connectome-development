import { Text } from "@mantine/core";
import dayjs from "dayjs";
import { RecordLink } from "~/components/RecordLink";
import { endOf, parseReference, type RecordReference } from "~/rrflow/client/references";
import type { RrdQueryRowView } from "~/rrflow/session";
import { iconExplorer } from "~/shared/assets/icons";
import { Icon } from "~/shared/ui/icon/Icon";
import { GeographyLink } from "../GeographyLink";
import { geoShapeOf } from "../GeographyMap/shape";
import { TIME_COLUMNS } from "./columns";
import { ValueCell } from "./ValueCell";

function TimeCell({ millis }: { millis: number }) {
	const date = new Date(millis);
	return (
		<Text
			fz="sm"
			title={`${date.toISOString()} (${dayjs(date).fromNow()}), ${millis} ms`}
		>
			<Icon
				path={iconExplorer}
				mt={-3}
			/>
			{date.toLocaleString()}
		</Text>
	);
}

export interface RowCellProps {
	row: RrdQueryRowView;
	column: string;
	onOpen: (reference: RecordReference) => void;
}

/** One cell of a row table, by the column's meaning: links, times and places, then typed values. */
export function RowCell({ row, column, onOpen }: RowCellProps) {
	if (column === "identity") {
		return (
			<Text
				span
				fz="sm"
				ff="monospace"
				title={row.identity}
			>
				{row.identity}
			</Text>
		);
	}
	if (column === "id") {
		const reference = parseReference(row.identity);
		return reference ? (
			<RecordLink value={reference} />
		) : (
			<ValueCell
				value={row.typed.id}
				onOpen={onOpen}
			/>
		);
	}
	if (column === "from" || column === "to" || column === "subject") {
		const end = column === "subject" ? subjectOf(row) : endOf(row.values, column);
		return end ? (
			<RecordLink value={end} />
		) : (
			<ValueCell
				value={undefined}
				onOpen={onOpen}
			/>
		);
	}
	if (column === "location") {
		const shape = geoShapeOf(row.values);
		return shape ? (
			<GeographyLink
				value={shape}
				title={[
					row.values.subject_kind && row.values.subject_id
						? `${row.values.subject_kind}:${row.values.subject_id}`
						: row.identity,
					row.values.field,
				]
					.filter(Boolean)
					.join(" ")}
			/>
		) : (
			<ValueCell
				value={undefined}
				onOpen={onOpen}
			/>
		);
	}
	const value = row.typed[column];
	if (TIME_COLUMNS.includes(column) && value?.type === "unsigned") {
		return <TimeCell millis={Number(value.value)} />;
	}
	return (
		<ValueCell
			value={value}
			onOpen={onOpen}
		/>
	);
}

function subjectOf(row: RrdQueryRowView): RecordReference | null {
	const kind = row.values.subject_kind;
	const id = row.values.subject_id;
	return kind && id ? { family: "record", kind, id } : null;
}
