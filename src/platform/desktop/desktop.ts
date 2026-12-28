import { getHotkeyHandler } from "@mantine/hooks";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open, save } from "@tauri-apps/plugin-dialog";
import { readFile, writeFile } from "@tauri-apps/plugin-fs";
import { attachConsole, info, warn } from "@tauri-apps/plugin-log";
import { arch, type } from "@tauri-apps/plugin-os";
import { open as openInBrowser } from "@tauri-apps/plugin-shell";
import type { ConnectomeConfig } from "../../config/model/config.ts";
import { followConfig } from "../../config/read.ts";
import { useConfigStore } from "../../config/stores/config.ts";
import type {
	EngramPreview,
	EngramSelection,
	InstanceStatus,
	ServedEngram,
} from "../../rrflow/projects/served.ts";
import { dispatchIntent } from "../../shared/intents/intents.ts";
import type { FileContent, FileFilter, PlatformAdapter } from "../adapter";
import type { Platform } from "../adapter.ts";
import { pickFiles, saveToPickedFile } from "../file-pickers";
import { followEngines } from "./engine-events";
import { openRequestedResources } from "./opened-resources";
import { queryFiles } from "./query-files";
import { checkForUpdates } from "./updates";
import { followWindowVisibility } from "./window-visibility";

/** The window is shown once its first screen is drawn, so it never opens blank. */
const SHOW_AFTER_MS = 500;
const TITLE_BAR = { darwin: 15, windows: 32, linux: 32 } satisfies Record<Platform, number>;

/** What a person chose for this project, or what serving is set to. */
const selected = (selection?: EngramSelection) =>
	selection ?? useConfigStore.getState().settings.serving;

/** Only a pending choice carries these; saved settings never do. */
const chosenOnly = (selection?: EngramSelection) => ({
	// Only an installation uses it; a project that is installed keeps its own.
	follow_seconds: useConfigStore.getState().settings.serving.followSeconds || undefined,
	mode: selection?.mode,
	installation_identity: selection?.installationIdentity,
	endpoint_credentials: selection?.endpointCredentialMapping,
});

/** Connectome in its own window, with the native process that runs engines. */
export class DesktopAdapter implements PlatformAdapter {
	readonly isServeSupported = true;
	readonly platform: Platform = type() === "macos" ? "darwin" : systemOf(type());
	readonly titlebarOffset = TITLE_BAR[this.platform];
	/** Query tabs that are files. */
	readonly queryFiles = queryFiles;
	readonly checkForUpdates = checkForUpdates;

	constructor() {
		followEngines();
		const window = getCurrentWindow();
		window.listen<string | null>("window:open_settings", ({ payload }) =>
			dispatchIntent("open-settings", payload ? { tab: payload } : undefined),
		);
		window.listen("open-resource", openRequestedResources);
		followWindowVisibility(() => checkForUpdates());

		document.addEventListener("DOMContentLoaded", () =>
			setTimeout(() => window.show(), SHOW_AFTER_MS),
		);
		document.addEventListener("contextmenu", (event) => event.preventDefault());
		document.body.addEventListener(
			"keydown",
			getHotkeyHandler([["mod+alt+i", () => this.toggleDevTools()]]),
		);
	}

	async initialize() {
		await attachConsole();
		openRequestedResources();
		checkForUpdates();
		followConfig(
			(config) => config.settings.appearance.windowScale,
			(scale) => getCurrentWebview().setZoom(scale / 100),
		);
		followConfig(
			(config) => config.settings.behavior.windowPinned,
			(pinned) => getCurrentWindow().setAlwaysOnTop(pinned),
		);
	}

	dumpDebug() {
		return {
			Platform: "Desktop",
			OS: type(),
			Architecture: arch(),
			WebView: navigator.userAgent,
		};
	}

	setWindowTitle(title: string) {
		return getCurrentWindow().setTitle(title || "Connectome");
	}

	async loadConfig() {
		return JSON.parse(await invoke<string>("load_config")) as Partial<ConnectomeConfig>;
	}

	setAsideConfig() {
		return invoke<string>("set_aside_config");
	}

	saveConfig(config: ConnectomeConfig) {
		return invoke<void>("save_config", { config: JSON.stringify(config) });
	}

	previewEngram(selection?: EngramSelection) {
		const { project, executable } = selected(selection);
		return invoke<EngramPreview>("rrd_engram_preview", {
			request: { project, executable, ...chosenOnly(selection) },
		});
	}

	serveEngram(acceptedPlanSha256?: string, selection?: EngramSelection) {
		const { project, executable } = selected(selection);
		return invoke<ServedEngram>("rrd_engram_serve", {
			request: {
				project,
				executable,
				...chosenOnly(selection),
				accepted_plan_sha256: acceptedPlanSha256,
				served_as: selection?.servedAs,
				own_engine: selection?.ownEngine ?? false,
			},
		});
	}

	projectInstances(projects: string[]) {
		const { executable } = selected();
		return invoke<InstanceStatus>("rrd_engram_status", { request: { projects, executable } });
	}

	stopEngram(project: string) {
		return invoke<boolean>("rrd_engram_stop", { project });
	}

	forgetProject(project: string) {
		return invoke<boolean>("rrd_engram_forget", { project });
	}

	openUrl(url: string) {
		return openInBrowser(url);
	}

	async saveFile(
		title: string,
		defaultPath: string,
		filters: FileFilter[],
		content: FileContent,
	) {
		if (await saveToPickedFile(content, defaultPath, filters)) return true;
		const path = await save({ title, defaultPath, filters });
		if (!path) return false;
		const made = await content();
		if (!made) throw new Error("File is empty");
		const bytes = await new Response(made instanceof Response ? made.body : made).arrayBuffer();
		await writeFile(path, new Uint8Array(bytes));
		return true;
	}

	async openFile(title: string, filters: FileFilter[], multiple: boolean) {
		const picked = await pickFiles(filters, multiple);
		if (picked) return picked;
		const chosen = await open({ title, filters, multiple });
		return Promise.all(
			[chosen ?? []]
				.flat()
				.map(async (path) => new File([new Uint8Array(await readFile(path))], path)),
		);
	}

	toggleDevTools() {
		return invoke<void>("toggle_devtools");
	}

	log(label: string, message: string) {
		info(`${label}: ${message}`);
	}

	warn(label: string, message: string) {
		warn(`${label}: ${message}`);
	}
}

/** Every other system Connectome is built for is Windows or Linux. */
function systemOf(system: string): Platform {
	return system === "windows" ? "windows" : "linux";
}
