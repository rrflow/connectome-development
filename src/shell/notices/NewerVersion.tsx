import { Alert, Button, Stack, Text } from "@mantine/core";
import { openModal } from "@mantine/modals";
import { invoke } from "@tauri-apps/api/core";
import { relaunch } from "@tauri-apps/plugin-process";
import { CONFIG_VERSION } from "~/config/model/config";
import { isDesktop } from "~/platform/current-adapter";
import { PrimaryTitle } from "~/ui/text/PrimaryTitle";

const ours = { version: CONFIG_VERSION };

async function restore() {
	await invoke("restore_config_backup", ours);
	await relaunch();
}

/**
 * Says that a newer Connectome saved this configuration, and offers the copy
 * kept from before that when there is one. It cannot be closed: nothing would
 * be read or saved behind it.
 */
export async function openNewerVersionNotice() {
	const kept = isDesktop && (await invoke<boolean>("has_config_backup", ours));
	openModal({
		closeOnClickOutside: false,
		closeOnEscape: false,
		title: <PrimaryTitle>Saved by a newer Connectome</PrimaryTitle>,
		children: (
			<Stack>
				<Text>
					A newer version of Connectome saved your configuration, and this one cannot read
					it.
				</Text>
				{kept ? (
					<>
						<Alert
							color="blue"
							title="There is a copy from before"
						>
							It can be restored. What you changed since that update is lost.
						</Alert>
						<Button onClick={restore}>Restore the copy</Button>
					</>
				) : (
					<Alert
						color="red"
						title="No copy was kept"
					>
						Update Connectome, or reset its configuration file, to go on.
					</Alert>
				)}
			</Stack>
		),
	});
}
