import { getCurrentWindow } from "@tauri-apps/api/window";
import { debounce } from "radash";
import type { ConnectomeConfig } from "~/config/model/config";
import { CONFIG_VERSION, readConfig } from "~/config/model/config";
import { useConfigStore } from "~/config/stores/config";
import { createWindowSync, type SharedConfig } from "~/config/window-sync";
import { createConfigWriteQueue } from "~/config/write-queue";
import { adapter, desktop } from "~/platform/current-adapter";
import { showError } from "~/ui/notices/Notify";
import { openNewerVersionNotice } from "../notices/NewerVersion";

const CHANGED = "config-updated";
/** Typing in a setting is one save, not one for each key. */
const SAVE_AFTER_MS = 250;

/** What is saved and sent: the configuration, without the store's own functions. */
const snapshot = () => JSON.parse(JSON.stringify(useConfigStore.getState())) as ConnectomeConfig;

/** Saves what is configured now. One save follows another, so an older one never ends last. */
export const persistCurrentConfig = createConfigWriteQueue(snapshot, (config) =>
	adapter.saveConfig(config),
);

const report = (what: string) => (error: unknown) => console.error(`Connectome ${what}`, error);

/** Keeps this window and the others of the same Connectome alike. */
async function shareBetweenWindows() {
	const current = getCurrentWindow();
	const sync = createWindowSync<ConnectomeConfig>({
		window: current.label,
		read: snapshot,
		apply: (config) => useConfigStore.setState(config),
		send: (message) => current.emit(CHANGED, message),
		onError: report("could not tell its other windows about a change"),
	});
	await current.listen<SharedConfig<ConnectomeConfig>>(CHANGED, ({ payload }) =>
		sync.receive(payload),
	);
	return sync;
}

/** Says what could not be read, and where the file it was in is now. */
async function reportUnread(unread: string[]) {
	const kept = await adapter.setAsideConfig();
	const content = new Error(
		`${unread.join("\n")}\n\nThe configuration as it was is kept: ${kept}`,
	);
	content.name = "Unread settings";
	showError({ title: "Some of what was saved could not be read", content });
}

/** Reads the saved configuration into the store, then saves every change made to it. */
export async function startConfigSync() {
	const loaded = await adapter.loadConfig();
	const version = loaded.configVersion ?? CONFIG_VERSION;
	if (version > CONFIG_VERSION) {
		// Nothing is read or saved: an older Connectome would lose what it does not know.
		setTimeout(openNewerVersionNotice, SAVE_AFTER_MS);
		return;
	}
	const { config: own, unread } = readConfig(loaded);
	// Before anything is saved over it.
	if (unread.length > 0) await reportUnread(unread);
	const config = (await adapter.processConfig?.(own)) ?? own;
	useConfigStore.setState(config);

	const save = debounce({ delay: SAVE_AFTER_MS }, () => {
		persistCurrentConfig().catch(report("could not save its configuration"));
	});
	const windows = desktop ? await shareBetweenWindows() : undefined;
	useConfigStore.subscribe(() => {
		// The window that made the change saves it.
		if (windows?.receiving) return;
		save();
		windows?.announce();
	});

	desktop?.queryFiles.prune();
}
