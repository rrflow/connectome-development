import { Alert } from "@mantine/core";
import { invoke } from "@tauri-apps/api/core";
import { relaunch } from "@tauri-apps/plugin-process";
import { useState } from "react";
import { useConfirmation } from "~/shared/ui/confirm/ConfirmationProvider";
import { useConfigStore } from "~/shell/stores/config";
import { useInterfaceStore } from "~/shell/stores/interface";

const majorOf = (version: string) => Number.parseInt(version, 10) || 0;

export interface UpdateState {
	phase: "idle" | "downloading" | "error";
	/** How much has been downloaded, in percent. */
	progress: number;
	version: string;
}

/**
 * Installs the newer version that was found and starts it. Another major
 * version is asked about first, and the configuration is kept before it: an
 * older Connectome could not read it again.
 */
export function useUpdate(): UpdateState & { startUpdate: () => void } {
	const update = useInterfaceStore((state) => state.availableUpdate);
	const [phase, setPhase] = useState<UpdateState["phase"]>("idle");
	const [progress, setProgress] = useState(0);
	const version = update?.version ?? "";
	const major = majorOf(version) > majorOf(import.meta.env.VERSION);

	const install = async () => {
		if (!update) return;
		setPhase("downloading");
		setProgress(0);
		try {
			if (major) {
				const config = useConfigStore.getState();
				await invoke("backup_config", {
					config: JSON.stringify(config),
					version: config.configVersion,
				});
			}
			let total = 0;
			let received = 0;
			await update.downloadAndInstall((step) => {
				if (step.event === "Started") total = step.data.contentLength ?? 0;
				if (step.event === "Progress") received += step.data.chunkLength;
				if (total > 0) setProgress(Math.round((received / total) * 100));
			});
			await relaunch();
		} catch (error) {
			console.error("Connectome could not install the update", error);
			setPhase("error");
		}
	};

	const confirmMajor = useConfirmation({
		title: "New major version",
		skippable: true,
		message: (
			<>
				This is a new major version of Connectome. Install it?
				<Alert
					mt="xl"
					color="orange"
					title="Warning"
				>
					It may not work with older versions of RRFlow.
				</Alert>
			</>
		),
		confirmText: "Install update",
		confirmProps: { color: undefined, variant: "gradient" },
		dismissText: "Don't update now",
		onConfirm: () => void install(),
		onDismiss: () => useInterfaceStore.getState().hideAvailableUpdate(),
	});

	/** One that failed can be tried again; one that runs is left to it. */
	const startUpdate = () => {
		if (phase === "downloading") return;
		if (major) confirmMajor();
		else void install();
	};

	return { phase, progress, version, startUpdate };
}
