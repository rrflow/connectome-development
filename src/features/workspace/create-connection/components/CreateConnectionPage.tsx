import {
	Alert,
	Box,
	Button,
	Group,
	Paper,
	ScrollArea,
	SegmentedControl,
	Stack,
} from "@mantine/core";
import { useRef, useState } from "react";
import { useImmer } from "use-immer";
import { readSavepoint } from "~/app/router/savepoint";
import { useConnectionNavigator } from "~/app/router/useConnectionNavigator";
import { useAbsoluteLocation } from "~/app/router/useLocation";
import { PageBreadcrumbs } from "~/features/workspace/text/PageBreadcrumbs";
import { connectionProblems } from "~/rrflow/client/runtime-profile";
import { Form } from "~/shared/ui/controls/Form";
import { PrimaryTitle } from "~/shared/ui/text/PrimaryTitle";
import { createBaseConnection } from "~/shell/config/defaults";
import type { Connection } from "~/shell/config/model/connection";
import { persistCurrentConfig } from "~/shell/config/sync";
import { ConnectionPart } from "~/shell/connections/ConnectionPart";
import { ConnectionProblem } from "~/shell/connections/ConnectionProblem";
import { ControlPlaneFields } from "~/shell/connections/ControlPlaneFields";
import { EngineFields } from "~/shell/connections/EngineFields";
import { LabelFields } from "~/shell/connections/LabelFields";
import { NameFields } from "~/shell/connections/NameFields";
import { applyTemplate } from "~/shell/connections/templates";
import { useConfigStore } from "~/shell/stores/config";
import { type ConnectionKind, KINDS, kindOf, linkedEndpoint, reachOf, switchKind } from "../kinds";
import { KindSummary } from "./KindSummary";
import { TemplateMenu } from "./TemplateMenu";

const TRAIL = [
	{ label: "Connectome", href: "/overview" },
	{ label: "Connections" },
	{ label: "Create" },
];

const CHOICES = Object.entries(KINDS).map(([value, { label }]) => ({ value, label }));

/** The connection the form starts with: the engine the address names, or the local one. */
function startingWith(): Connection {
	const linked = linkedEndpoint(new URLSearchParams(window.location.search).get("runtime"));
	return {
		...createBaseConnection(useConfigStore.getState().settings),
		target: "runtime",
		name: linked ? "Managed RRFlow" : KINDS.runtime.name,
		endpoint: linked ?? { ...KINDS.runtime.endpoint },
	};
}

/**
 * Adds the connection and waits until it is written: what is said to be saved
 * is there after a reload. One that could not be written is not kept.
 */
async function add(connection: Connection) {
	useConfigStore.getState().addConnection(connection);
	try {
		await persistCurrentConfig();
	} catch (cause) {
		useConfigStore.getState().removeConnection(connection.id);
		throw cause;
	}
}

/** Where a connection to an engine, or to an enterprise control plane, is made. */
export function CreateConnectionPage() {
	const [, navigate] = useAbsoluteLocation();
	const openConnection = useConnectionNavigator();
	const [connection, setConnection] = useImmer(startingWith);
	const [saving, setSaving] = useState(false);
	const [failure, setFailure] = useState<string | null>(null);
	/** What was typed for a kind that is not the one on screen. */
	const left = useRef<Partial<Record<ConnectionKind, ReturnType<typeof reachOf>>>>({});

	const kind = kindOf(connection);
	const problems = connectionProblems(connection);
	const fields = { value: connection, onChange: setConnection };

	const choose = (next: ConnectionKind) => {
		if (next === kind) return;
		left.current[kind] = reachOf(connection);
		const before = left.current[next];
		setConnection((draft) => switchKind(draft, next, before));
	};

	const submit = async () => {
		if (saving || problems.length > 0) return;
		setSaving(true);
		setFailure(null);
		try {
			await add(connection);
			if (kind === "control-plane") navigate(`/control/${connection.id}`);
			else openConnection(connection.id);
		} catch (cause) {
			setFailure(cause instanceof Error ? cause.message : String(cause));
		} finally {
			setSaving(false);
		}
	};

	return (
		<Box
			flex={1}
			pos="relative"
		>
			<ScrollArea
				pos="absolute"
				inset={0}
				mt={18}
				scrollbars="y"
				type="scroll"
				styles={{ content: { display: "block", minWidth: 0 } }}
			>
				<Form
					onSubmit={submit}
					px="xl"
					mx="auto"
					maw={1200}
					pb={68}
				>
					<Stack gap="xl">
						<Stack gap="md">
							<PageBreadcrumbs items={TRAIL} />
							<Group>
								<PrimaryTitle
									fz={32}
									flex={1}
								>
									Connect to RRFlow
								</PrimaryTitle>
								<TemplateMenu
									onApply={(template) =>
										setConnection((draft) => applyTemplate(draft, template))
									}
								/>
							</Group>
							<SegmentedControl
								fullWidth
								data={CHOICES}
								value={kind}
								onChange={(next) => choose(next as ConnectionKind)}
							/>
							<KindSummary kind={kind} />
						</Stack>
						<ConnectionPart
							title="Instance identity"
							about="Name this RRFlow runtime so it is easy to find later."
						>
							<NameFields {...fields} />
						</ConnectionPart>
						{kind === "control-plane" ? (
							<ConnectionPart
								title="Enterprise endpoint"
								about="Connect to the optional RRFlow enterprise management plane."
							>
								<Paper p="lg">
									<ControlPlaneFields {...fields} />
								</Paper>
							</ConnectionPart>
						) : (
							<ConnectionPart
								title="Runtime endpoint"
								about="Connect directly now; a mesh adapter may resolve the same RRD endpoint later."
							>
								<Paper p="lg">
									<EngineFields {...fields} />
								</Paper>
							</ConnectionPart>
						)}
						<ConnectionPart
							title="Labels"
							about="Labels to filter the project list by."
						>
							<LabelFields {...fields} />
						</ConnectionPart>
						{failure && (
							<Alert
								color="red"
								title="Could not save connection"
							>
								{failure}
							</Alert>
						)}
						<Group>
							<Button
								color="obsidian"
								onClick={() => navigate(readSavepoint().path)}
							>
								Back
							</Button>
							<Button
								type="submit"
								variant="gradient"
								disabled={problems.length > 0}
								loading={saving}
							>
								{kind === "control-plane"
									? "Save & open enterprise"
									: "Save & connect to RRD"}
							</Button>
							<ConnectionProblem problems={problems} />
						</Group>
					</Stack>
				</Form>
			</ScrollArea>
		</Box>
	);
}
