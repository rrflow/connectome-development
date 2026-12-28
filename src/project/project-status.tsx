import { Badge, Group } from "@mantine/core";
import { iconBook, iconPlay, iconRefresh } from "~/shared/assets/icons";
import { ActionButton } from "~/shared/ui/controls/ActionButton";
import { Icon } from "~/shared/ui/icon/Icon";
import { dispatchIntent } from "~/shell/intents/intents";
import { ConnectionMenu } from "./connection-menu";

/** What a handshake with the project's engine came to. */
const STATES = {
	connected: ["green", "RRD connected"],
	reconnecting: ["yellow", "Reconnecting"],
	// A cached handshake must not claim a connection the engine no longer answers.
	unreachable: ["yellow", "Unreachable"],
	rejected: ["red", "Rejected"],
	negotiating: ["gray", "Negotiating"],
} as const;

export interface ProjectStatusProps {
	state: keyof typeof STATES;
	instance?: string;
	signedIn: boolean;
	checking: boolean;
	onOpen: (path: string) => void;
	onReconnect: () => void;
	onGlossary: () => void;
}

/** The state of the project's engine, and the actions every view shares. */
export function ProjectStatus(props: ProjectStatusProps) {
	const [color, label] = STATES[props.state];
	return (
		<Group
			gap="xs"
			wrap="nowrap"
		>
			<ConnectionMenu
				signedIn={props.signedIn}
				instance={props.instance}
				onOpen={props.onOpen}
			>
				<Badge
					variant="dot"
					color={color}
				>
					{label}
				</Badge>
			</ConnectionMenu>
			<ActionButton
				label="Manage projects"
				onClick={() => dispatchIntent("toggle-serving")}
			>
				<Icon path={iconPlay} />
			</ActionButton>
			<ActionButton
				label="Reconnect"
				loading={props.checking}
				onClick={props.onReconnect}
			>
				<Icon path={iconRefresh} />
			</ActionButton>
			<ActionButton
				label="What do these words mean?"
				onClick={props.onGlossary}
			>
				<Icon path={iconBook} />
			</ActionButton>
		</Group>
	);
}
