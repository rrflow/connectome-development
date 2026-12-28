import { Button, Divider, Group, Paper, ScrollArea, Stack, Text } from "@mantine/core";
import type { FallbackProps } from "react-error-boundary";
import { iconCheck, iconCopy, iconRefresh, iconWarning } from "../../shared/assets/icons.ts";
import { useVersionCopy } from "../../shell/settings/useVersionCopy.ts";
import { Icon } from "../../ui/icon/Icon.tsx";
import { ErrorParts, ReportButton } from "../../ui/notices/ErrorDetails.tsx";
import { PrimaryTitle } from "../../ui/text/PrimaryTitle.tsx";

/** What stands in for a window that could not be drawn. */
export function CrashPage({ error, resetErrorBoundary }: FallbackProps) {
	const [copyVersion, { copied }] = useVersionCopy();
	// Anything can be thrown, and this page must not fail on it.
	const thrown = error instanceof Error ? error : new Error(String(error));
	return (
		<ScrollArea
			h="100%"
			bg="var(--mantine-color-body)"
		>
			<Paper
				p="xl"
				maw={800}
				mx="auto"
				my={75}
			>
				<Stack gap="lg">
					<Group c="bright">
						<Icon
							path={iconWarning}
							size="lg"
						/>
						<PrimaryTitle>Connectome encountered an error</PrimaryTitle>
					</Group>
					<Text>
						What went wrong is below. If it looks like a fault in Connectome, please
						report it.
					</Text>
					<Group>
						<Button
							size="xs"
							variant="gradient"
							leftSection={<Icon path={iconRefresh} />}
							onClick={resetErrorBoundary}
						>
							Reload Connectome
						</Button>
						<ReportButton />
						<Button
							size="xs"
							color="obsidian"
							leftSection={<Icon path={copied ? iconCheck : iconCopy} />}
							onClick={copyVersion}
						>
							{copied ? "Copied!" : "Copy version information"}
						</Button>
					</Group>
					<Divider />
					<ErrorParts error={thrown} />
				</Stack>
			</Paper>
		</ScrollArea>
	);
}
