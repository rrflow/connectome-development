import { Box, Group, Text, UnstyledButton } from "@mantine/core";
import classes from "~/project/style.module.scss";
import type { RrdNodeView } from "~/rrflow/session";

interface RecordRowProps {
	record: RrdNodeView;
	color: string;
	detail?: string;
	onSelect: (record: string) => void;
}

export function RecordRow({ record, color, detail, onSelect }: RecordRowProps) {
	return (
		<UnstyledButton
			px={6}
			py={4}
			onClick={() => onSelect(record.id)}
			className={classes.row}
		>
			<Group
				gap={8}
				wrap="nowrap"
			>
				<Box
					w={9}
					h={9}
					bg={color}
					style={{ borderRadius: "50%", flexShrink: 0 }}
				/>
				<Text
					fz="sm"
					truncate
					title={record.label}
				>
					{record.label}
				</Text>
				{detail && (
					<Text
						fz="xs"
						c="slate"
						ml="auto"
						style={{ flexShrink: 0 }}
					>
						{detail}
					</Text>
				)}
			</Group>
		</UnstyledButton>
	);
}
