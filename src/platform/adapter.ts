import type {
	EngramPreview,
	EngramSelection,
	InstanceStatus,
	ServedEngram,
} from "~/rrflow/projects/served";
import type { ConnectomeConfig } from "~/shell/config/model/config";

/** The system this computer runs. */
export type Platform = "darwin" | "windows" | "linux";
/** Whether an address opens here or in the browser. */
export type UrlTarget = "internal" | "external";

export interface FileFilter {
	name: string;
	extensions: string[];
}

/** What a save writes; made only once a person has chosen where. */
export type FileContent = () => Result<string | Blob | Response | null>;

/** Starting, watching and stopping the projects of this computer. */
export interface ProjectServing {
	/** What serving a project would do, for a person to accept. */
	previewEngram(selection?: EngramSelection): Promise<EngramPreview>;

	/**
	 * Serves a project and waits until it is ready: installs it when it has no
	 * engram, attaches to it when another process serves it, and otherwise
	 * starts the engine on a loopback port.
	 */
	serveEngram(acceptedPlanSha256?: string, selection?: EngramSelection): Promise<ServedEngram>;

	/**
	 * Every project instance the native registry tracks. It looks at each one
	 * first, and proves and attaches an instance started elsewhere for any of
	 * the known `projects`.
	 */
	projectInstances(projects: string[]): Promise<InstanceStatus>;

	/**
	 * Stops the engine this desktop started for the project, or dismisses its
	 * failure. One started elsewhere is never stopped. Says whether one was.
	 */
	stopEngram(project: string): Promise<boolean>;

	/**
	 * Stops tracking a project that is removed from Connectome, and the engine
	 * this desktop started for it. The project's files are never touched.
	 */
	forgetProject(project: string): Promise<boolean>;
}

/** What Connectome needs from where it runs: a desktop window, a page, or a container's page. */
export interface PlatformAdapter extends ProjectServing {
	platform: Platform;
	/** Whether there is a native process that can serve a project. */
	isServeSupported: boolean;
	/** How much of the top of the window the system's own title bar takes. */
	titlebarOffset: number;

	/** Starts what needs the saved configuration to have been read. */
	initialize(): Result<void>;
	/** What a report of a fault should say about where it happened. */
	dumpDebug(): Record<string, string>;
	setWindowTitle(title: string): Promise<void>;

	/** The saved configuration, or an empty object when there is none. */
	loadConfig(): Promise<Partial<ConnectomeConfig>>;
	/** Keeps the saved configuration as it is under another name, and says where. */
	setAsideConfig(): Promise<string>;
	/** Adds what this environment configures itself to what a person saved. */
	processConfig?(config: ConnectomeConfig): Result<ConnectomeConfig>;
	saveConfig(config: ConnectomeConfig): Promise<void>;

	openUrl(url: string, target?: UrlTarget): Promise<void>;
	/** Asks where to save, and writes there. False when nothing was chosen. */
	saveFile(
		title: string,
		defaultPath: string,
		filters: FileFilter[],
		content: FileContent,
	): Promise<boolean>;
	/** Asks for files to read. None when nothing was chosen. */
	openFile(title: string, filters: FileFilter[], multiple: boolean): Promise<File[]>;

	log(label: string, message: string): void;
	warn(label: string, message: string): void;
}
