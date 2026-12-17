import { Box, Button, Divider, Group, Stack, Text, Title } from "@mantine/core";
import { openModal } from "@mantine/modals";
import type { ReactNode } from "react";
import { CodeBlock } from "~/components/CodeBlock";
import { Icon } from "~/components/Icon";
import { adapter } from "~/platform";
import { iconBug, iconWarning } from "~/shared/assets/icons";

const ISSUES = "https://github.com/rrflow/connectome-development/issues";

/** What an error's cause says, whatever was thrown. */
function causeOf({ cause }: Error): string | undefined {
	if (cause === undefined || cause === null) return undefined;
	if (cause instanceof Error) return cause.message;
	return typeof cause === "string" ? cause : JSON.stringify(cause, null, 2);
}

function ErrorDetails({ error }: { error: Error }) {
	const parts = [
		{ title: "Message", text: error.message },
		{ title: "Cause", text: causeOf(error) },
		{ title: "Stack trace", text: error.stack },
	];
	return (
		<Stack gap="lg">
			{parts.map(
				({ title, text }) =>
					text && (
						<Box key={title}>
							<Title order={3}>{title}</Title>
							<CodeBlock value={text} />
						</Box>
					),
			)}
			<Divider />
			<Group justify="space-between">
				<Text>If this looks like a fault in Connectome, please report it.</Text>
				<Button
					size="xs"
					leftSection={<Icon path={iconBug} />}
					onClick={() => adapter.openUrl(ISSUES)}
				>
					File an issue
				</Button>
			</Group>
		</Stack>
	);
}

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
		children: <ErrorDetails error={error} />,
	});
}
