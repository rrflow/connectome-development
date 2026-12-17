import { Alert, List, Text } from "@mantine/core";
import { engineDrift } from "~/rrflow/connection/engine-drift";
import offer from "~/rrflow/fixtures/engine-offer.json";
import type { RrdServiceCapabilities } from "~/rrflow/runtime";
import { iconWarning } from "~/shared/assets/icons";
import { Icon } from "~/shared/ui/icon/Icon";

/**
 * Says so when the connected engine's version or capabilities differ from the
 * engine this Connectome was built against, and shows nothing when they agree.
 */
export function EngineDriftNotice({ service }: { service: RrdServiceCapabilities }) {
	const differences = engineDrift(
		{ version: service.implementation_version, capabilities: service.capabilities },
		{ version: import.meta.env.RRFLOW_ENGINE_VERSION, capabilities: offer.capabilities },
	);
	if (differences.length === 0) return null;
	return (
		<Alert
			color="yellow"
			title="This engine differs from the one Connectome was built against"
			icon={<Icon path={iconWarning} />}
		>
			<List size="sm">
				{differences.map((difference) => (
					<List.Item key={difference}>{difference}</List.Item>
				))}
			</List>
			<Text
				size="xs"
				c="dimmed"
				mt="xs"
			>
				{`Built against engine ${import.meta.env.RRFLOW_ENGINE_VERSION} at ${import.meta.env.RRFLOW_ENGINE_REVISION.slice(0, 7)}. Views may be refused or read differently until the two match.`}
			</Text>
		</Alert>
	);
}
