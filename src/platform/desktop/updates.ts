import { info } from "@tauri-apps/plugin-log";
import { check } from "@tauri-apps/plugin-updater";
import { compareVersions } from "compare-versions";
import { showError, showInfo } from "~/shared/ui/notices/notify";
import { useConfigStore } from "~/shell/stores/config";
import { useInterfaceStore } from "~/shell/stores/interface";

const CURRENT: string = import.meta.env.VERSION;

/**
 * Looks for a newer Connectome and offers it. A version is offered by itself
 * once; a person who `asked` is told the answer, whatever it is.
 */
export async function checkForUpdates(asked = false) {
	const { lastPromptedVersion, setLastPromptedVersion } = useConfigStore.getState();
	try {
		const found = await check();
		if (found && compareVersions(found.version, CURRENT) > 0) {
			info(`Updater: ${found.version} is newer than ${CURRENT}`);
			const offer = asked || found.version !== lastPromptedVersion;
			useInterfaceStore.getState().setAvailableUpdate(found, offer);
			setLastPromptedVersion(found.version);
		} else if (asked) {
			showInfo({
				title: "No newer version",
				subtitle: `Connectome ${CURRENT} is the latest.`,
			});
		}
	} catch (cause) {
		console.warn("Connectome could not check for updates", cause);
		if (asked) {
			const content = cause instanceof Error ? cause : new Error(String(cause));
			showError({ title: "Updates could not be checked", content });
		}
	}
}
