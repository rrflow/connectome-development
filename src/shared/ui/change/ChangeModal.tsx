import { Alert, Button, Group, Modal, Stack, Text } from "@mantine/core";
import type { ReactNode } from "react";
import { iconErrorCircle } from "~/shared/assets/icons";
import { Icon } from "~/shared/ui/icon/Icon";
import { ChangePreview } from "./ChangePreview";
import type { ChangeHandle } from "./useChange";

export interface ChangeModalProps {
	opened: boolean;
	title: string;
	description?: ReactNode;
	change: ChangeHandle;
	commitLabel: string;
	onClose: () => void;
}

/**
 * A previewed change waiting for its commit: what it writes, or why the
 * engine refused it, then Commit or Discard. The preview is the confirmation:
 * nothing reaches the engram without it.
 */
export function ChangeModal({
	opened,
	title,
	description,
	change,
	commitLabel,
	onClose,
}: ChangeModalProps) {
	const close = () => {
		change.discard();
		onClose();
	};
	const commit = async () => {
		if (await change.commit()) onClose();
	};

	return (
		<Modal
			opened={opened}
			onClose={close}
			title={title}
			size="lg"
		>
			<Stack gap="md">
				{description && <Text>{description}</Text>}
				{change.busy === "preview" && (
					<Text c="slate">Asking the engine to preview it…</Text>
				)}
				{change.error && (
					<Alert
						color="red"
						title="The engine refused this change"
						icon={<Icon path={iconErrorCircle} />}
						style={{ whiteSpace: "pre-wrap" }}
					>
						{change.error}
					</Alert>
				)}
				{change.preview && <ChangePreview preview={change.preview} />}
				<Group justify="flex-end">
					<Button
						variant="light"
						color="slate"
						onClick={close}
					>
						Discard
					</Button>
					<Button
						variant="gradient"
						disabled={!change.preview}
						loading={change.busy === "commit"}
						onClick={commit}
					>
						{commitLabel}
					</Button>
				</Group>
			</Stack>
		</Modal>
	);
}
