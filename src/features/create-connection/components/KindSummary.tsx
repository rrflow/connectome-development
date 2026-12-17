import { Badge, Box, Group, Paper, SimpleGrid, Text, ThemeIcon } from "@mantine/core";
import { iconChart, iconDatabase, iconQuery, iconRelation } from "~/shared/assets/icons";
import { Icon } from "~/shared/ui/icon/Icon";
import type { ConnectionKind } from "../kinds";
import classes from "./summary.module.scss";

const SUMMARY: Record<ConnectionKind, { badge: string; title: string; detail: string }> = {
	runtime: {
		badge: "Direct RRD bootstrap",
		title: "Attach Connectome to an RRD instance",
		detail: "Connectome verifies HTTP transport, engine readiness, RRD protocol v1, and the runtime instance identity before exposing any higher-level capability.",
	},
	"control-plane": {
		badge: "Optional enterprise plane",
		title: "Attach Connectome to an RRFlow enterprise control plane",
		detail: "The profile is stored locally. Connectome performs a strict RRFlow control handshake, then loads managed instances, deployment state, versions, regions, and control capabilities.",
	},
};

const STEPS = [
	{ icon: iconDatabase, label: "HTTP", detail: "Liveness & readiness" },
	{ icon: iconRelation, label: "Identity", detail: "Protocol & instance" },
	{ icon: iconQuery, label: "Mesh", detail: "Endpoint adapter boundary" },
	{ icon: iconChart, label: "Attune", detail: "Resumable engine job" },
];

/** What connecting to this kind of place does, before anything is typed. */
export function KindSummary({ kind }: { kind: ConnectionKind }) {
	const { badge, title, detail } = SUMMARY[kind];
	return (
		<Paper
			p="xl"
			className={classes.summary}
		>
			<Group
				align="flex-start"
				wrap="nowrap"
			>
				<Box flex={1}>
					<Group gap="xs">
						<Badge
							variant="light"
							color="violet"
						>
							{badge}
						</Badge>
						<Badge
							variant="dot"
							color="green"
						>
							RRFlow native protocol
						</Badge>
					</Group>
					<Text
						fz="xl"
						fw={650}
						c="bright"
						mt="md"
					>
						{title}
					</Text>
					<Text
						maw={720}
						mt={4}
					>
						{detail}
					</Text>
				</Box>
				<Box
					className={classes.pulse}
					aria-hidden
				>
					<span />
					<span />
					<span />
				</Box>
			</Group>
			<SimpleGrid
				cols={{ base: 2, sm: 4 }}
				mt="xl"
				spacing="sm"
			>
				{STEPS.map((step) => (
					<Group
						key={step.label}
						className={classes.step}
						wrap="nowrap"
					>
						<ThemeIcon
							variant="light"
							color="violet"
						>
							<Icon path={step.icon} />
						</ThemeIcon>
						<Box>
							<Text
								fz="sm"
								fw={650}
								c="bright"
							>
								{step.label}
							</Text>
							<Text fz="xs">{step.detail}</Text>
						</Box>
					</Group>
				))}
			</SimpleGrid>
		</Paper>
	);
}
