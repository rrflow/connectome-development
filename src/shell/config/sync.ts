import { getCurrentWindow } from "@tauri-apps/api/window";
import { assign, debounce, isEmpty } from "radash";
import { adapter } from "~/adapter";
import { DesktopAdapter } from "~/adapter/desktop";
import type { ConnectomeConfig } from "~/shared/types";
import { useConfigStore } from "~/shell/stores/config";
import { CONFIG_VERSION, createBaseConfig } from "./defaults";
import { applyMigrations } from "./migrations";
import { openNewerVersionNotice } from "./NewerVersion";
import { createWindowSync, type SharedConfig } from "./window-sync";
import { createConfigWriteQueue } from "./write-queue";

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

/** Reads the saved configuration into the store, then saves every change made to it. */
export async function startConfigSync() {
	const loaded = await adapter.loadConfig();
	const saved = isEmpty(loaded) ? createBaseConfig() : loaded;
	if (saved.configVersion > CONFIG_VERSION) {
		// Nothing is read or saved: an older Connectome would lose what it does not know.
		setTimeout(openNewerVersionNotice, SAVE_AFTER_MS);
		return;
	}
	const own = applyMigrations(saved);
	const config = (await adapter.processConfig?.(own)) ?? own;
	useConfigStore.setState(assign<ConnectomeConfig>(useConfigStore.getState(), config));

	const save = debounce({ delay: SAVE_AFTER_MS }, () => {
		persistCurrentConfig().catch(report("could not save its configuration"));
	});
	const windows = adapter instanceof DesktopAdapter ? await shareBetweenWindows() : undefined;
	useConfigStore.subscribe(() => {
		// The window that made the change saves it.
		if (windows?.receiving) return;
		save();
		windows?.announce();
	});

	if (adapter instanceof DesktopAdapter) adapter.pruneQueryFiles();
}
