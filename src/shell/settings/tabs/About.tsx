import { Button, Stack, Text } from "@mantine/core";
import { format } from "date-fns";
import { useState } from "react";
import { adapter, isDesktop } from "~/adapter";
import type { DesktopAdapter } from "~/adapter/desktop";
import { Icon } from "~/components/Icon";
import { LearnMore } from "~/components/LearnMore";
import { useVersionCopy } from "~/hooks/app/debug";
import { RRD_PROTOCOL, RRD_PROTOCOL_VERSION } from "~/rrflow/runtime";
import { iconCheck, iconReset, iconWrench } from "~/shared/assets/icons";
import { isDevelopment, isPreview } from "~/shared/util/config/environment";
import { SettingsPage } from "../layout";
import classes from "../style.module.scss";

const build = import.meta.env;
const kind = isPreview ? " (pre)" : isDevelopment ? " (dev)" : "";

/** What this build is, and the engine and protocol it was built for. */
const FACTS: [string, string][] = [
	["Version", `${build.VERSION} ${build.CHANNEL}${kind}`],
	["Build date", format(build.DATE, "MMMM do, yyyy")],
	["Build time", format(build.DATE, "HH:mm:ss OOO")],
	["Build mode", build.MODE],
	["RRD protocol", `${RRD_PROTOCOL} v${RRD_PROTOCOL_VERSION}`],
	[
		"RRFlow engine",
		`${build.RRFLOW_ENGINE_VERSION} (${build.RRFLOW_ENGINE_REVISION.slice(0, 7)})`,
	],
];

export function AboutTab() {
	const [copyDebug, { copied }] = useVersionCopy();
	const [checking, setChecking] = useState(false);

	const checkForUpdates = async () => {
		setChecking(true);
		try {
			await (adapter as DesktopAdapter).checkForUpdates(true);
		} finally {
			setChecking(false);
		}
	};

	return (
		<SettingsPage>
			<Text c="obsidian">Connectome &copy; {new Date().getFullYear()} AngryVibes LLC</Text>
			<Stack
				gap="xs"
				mt="xl"
			>
				{FACTS.map(([label, value]) => (
					<Text key={label}>
						{label}:{" "}
						<Text
							span
							c="bright"
							className={classes.value}
						>
							{value}
						</Text>
					</Text>
				))}
			</Stack>
			<Stack mt="xl">
				<LearnMore href="https://github.com/rrflow/connectome-development">
					GitHub Repository
				</LearnMore>
				<LearnMore href="https://github.com/rrflow/rrflow-development">
					RRFlow engine repository
				</LearnMore>
			</Stack>
			<Stack
				mt="xl"
				maw={250}
			>
				<Button
					size="xs"
					variant="light"
					color={copied ? "rrflow" : "obsidian"}
					rightSection={<Icon path={copied ? iconCheck : iconWrench} />}
					onClick={copyDebug}
				>
					Copy environment information
				</Button>
				{isDesktop && (
					<Button
						size="xs"
						variant="light"
						color="obsidian"
						rightSection={
							<Icon
								path={iconReset}
								spin={checking}
							/>
						}
						onClick={checkForUpdates}
					>
						Check for updates
					</Button>
				)}
			</Stack>
		</SettingsPage>
	);
}
