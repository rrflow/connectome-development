import { Box, Button, Divider, Group, Stack, Text, Title } from "@mantine/core";
import { openModal } from "@mantine/modals";
import type { ReactNode } from "react";
import { adapter } from "../../platform/current-adapter.ts";
import { iconBug, iconWarning } from "../../shared/assets/icons.ts";
import { CodeBlock } from "../code/CodeBlock.tsx";
import { Icon } from "../icon/Icon.tsx";

const ISSUES = "https://github.com/rrflow/connectome-development/issues";

/** What an error's cause says, whatever was thrown. */
function causeOf({ cause }: Error): string | undefined {
	if (cause === undefined || cause === null) return undefined;
	if (cause instanceof Error) return cause.message;
	if (typeof cause === "string") return cause;
	try {
		return JSON.stringify(cause, null, 2);
	} catch {
		// Something that holds itself cannot be written out.
		return String(cause);
	}
}

/** Everything an error says about itself. */
export function ErrorParts({ error }: { error: Error }) {
	const parts = [
		{ title: "Message", text: error.message },
		{ title: "Cause", text: causeOf(error) },
		{ title: "Stack trace", text: error.stack },
	];
	return parts.map(
		({ title, text }) =>
			text && (
				<Box key={title}>
					<Title order={3}>{title}</Title>
					<CodeBlock value={text} />
				</Box>
			),
	);
}

export const ReportButton = () => (
	<Button
		size="xs"
		leftSection={<Icon path={iconBug} />}
		onClick={() => adapter.openUrl(ISSUES)}
	>
		File an issue
	</Button>
);

/** Opens everything an error says about itself. */
export function openErrorDetails(title: ReactNode, error: Error) {
	openModal({
		modalId: "error",
		size: "xl",
		withCloseButton: true,
		title: (
			<Group c="bright">
				<Icon
					path={iconWarning}
					size="lg"
				/>
				<Title>{title}</Title>
			</Group>
		),
		children: (
			<Stack gap="lg">
				<ErrorParts error={error} />
				<Divider />
				<Group justify="space-between">
					<Text>If this looks like a fault in Connectome, please report it.</Text>
					<ReportButton />
				</Group>
			</Stack>
		),
	});
}
