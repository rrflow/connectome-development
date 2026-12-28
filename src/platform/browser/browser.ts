import type { ConnectomeConfig } from "../../config/model/config.ts";
import type { EngramPreview, InstanceStatus, ServedEngram } from "../../rrflow/projects/served.ts";
import type { FileContent, FileFilter, PlatformAdapter } from "../adapter";
import type { Platform, UrlTarget } from "../adapter.ts";
import { fileOf, pickFiles, saveToPickedFile } from "../file-pickers";
import { readBrowserConfig, setAsideBrowserConfig, writeBrowserConfig } from "./config";

const NEEDS_DESKTOP = "A page cannot run an engine. Use the Connectome desktop app.";

function systemOf(userAgent: string): Platform {
	if (/mac/i.test(userAgent)) return "darwin";
	return /linux/i.test(userAgent) ? "linux" : "windows";
}

/** Lets the browser download a file, where a page may not ask for a place to save. */
function download(file: File) {
	const url = URL.createObjectURL(file);
	const link = document.createElement("a");
	link.href = url;
	link.download = file.name;
	link.click();
	URL.revokeObjectURL(url);
}

/** Asks for files the way every browser can. Closing the window chooses none. */
function chooseFiles(filters: FileFilter[], multiple: boolean): Promise<File[]> {
	const input = document.createElement("input");
	input.type = "file";
	input.multiple = multiple;
	input.accept = filters
		.flatMap(({ extensions }) => extensions.map((extension) => `.${extension}`))
		.join(",");
	return new Promise((resolve) => {
		input.addEventListener("change", () => resolve([...(input.files ?? [])]));
		input.addEventListener("cancel", () => resolve([]));
		input.click();
	});
}

/** Connectome as a page. It reads engines that are running and runs none. */
export class BrowserAdapter implements PlatformAdapter {
	readonly isServeSupported: boolean = false;
	readonly titlebarOffset = 0;
	readonly platform = systemOf(navigator.userAgent);

	initialize() {}

	dumpDebug(): Record<string, string> {
		return { Platform: "Web", "User Agent": navigator.userAgent };
	}

	async setWindowTitle(title: string) {
		document.title = title || "Connectome";
	}

	async loadConfig() {
		return ((await readBrowserConfig()) ?? {}) as Partial<ConnectomeConfig>;
	}

	setAsideConfig() {
		return setAsideBrowserConfig();
	}

	saveConfig(config: ConnectomeConfig) {
		return writeBrowserConfig(config);
	}

	async previewEngram(): Promise<EngramPreview> {
		throw new Error(NEEDS_DESKTOP);
	}

	async serveEngram(): Promise<ServedEngram> {
		throw new Error(NEEDS_DESKTOP);
	}

	async projectInstances(): Promise<InstanceStatus> {
		return { revision: 0, instances: [] };
	}

	async stopEngram(): Promise<boolean> {
		throw new Error(NEEDS_DESKTOP);
	}

	async forgetProject(): Promise<boolean> {
		return false;
	}

	async openUrl(url: string, target: UrlTarget = "external") {
		window.open(url, target === "internal" ? "_self" : "_blank");
	}

	async saveFile(
		_title: string,
		defaultPath: string,
		filters: FileFilter[],
		content: FileContent,
	) {
		if (await saveToPickedFile(content, defaultPath, filters)) return true;
		const made = await content();
		if (!made) throw new Error("File is empty");
		download(await fileOf(made, defaultPath));
		return true;
	}

	async openFile(_title: string, filters: FileFilter[], multiple: boolean) {
		return (await pickFiles(filters, multiple)) || chooseFiles(filters, multiple);
	}

	log(label: string, message: string) {
		console.log(`${label}: ${message}`);
	}

	warn(label: string, message: string) {
		console.warn(`${label}: ${message}`);
	}
}
