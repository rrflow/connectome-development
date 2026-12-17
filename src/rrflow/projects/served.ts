/*
 * What the native process says about the engines of this computer: which one it
 * ran, what serving a project would do, and every project's instance.
 */

/** Whether a project's engram is made anew, or was there before. */
export type InstallMode = "fresh" | "existing";

/** How the desktop chose the engine it ran. */
export type EngineSource = "override" | "sidecar" | "path";

/** The `rrflow` executable the desktop ran: where, how it was chosen, and what it hashes to. */
export interface EngineBinding {
	path: string;
	source: EngineSource;
	sha256: string;
	/** The RRFlow revision a bundled engine was built from. */
	revision?: string;
}

export interface EngramSelection {
	project: string;
	mode?: InstallMode; // a pending preview states it; absent, the folder decides
	executable: string;
	/** The identity a pending installation preview was planned with. */
	installationIdentity?: string;
	/** Explicit per-project mapping path; never contains credential values. */
	endpointCredentialMapping?: string;
	/** The `namespace::project` to serve the project as. */
	servedAs?: string;
	/** Serve it in an engine process of its own. */
	ownEngine?: boolean;
	/** Connectome's own, for trying something: it is deleted when it is closed. */
	scratch?: boolean;
}

export interface EngramPreview {
	project: string;
	mode: InstallMode | null; // present with `installation`: what the folder called for
	engine: EngineBinding;
	installation: { installation: { plan_sha256: string }; [key: string]: unknown } | null;
	/** Present with `installation`: keep it with the preview to apply the same plan. */
	installation_identity: string | null;
}

/** The engram the native process is serving, as the webview may see it: coordinates only. */
export interface ServedEngram {
	project: string;
	endpoint: string;
	instance: string;
	credential_path: string;
	installed: boolean;
	/** Who started the instance: this desktop, or a process elsewhere. */
	origin: InstanceOrigin;
	/** The `namespace::project` its engine serves it under, when it has one. */
	served_as?: string;
	/** Whether this desktop started it in an engine process of its own. */
	own_engine?: boolean;
	/** The engine this desktop ran; absent for an instance started elsewhere. */
	engine?: EngineBinding;
	/** The mapping path this desktop started the engine with; never its contents. */
	endpoint_credentials?: string | null;
}

export type EngramStageName = "engine" | "attach" | "install" | "serve" | "ready";

export type InstanceState = "starting" | "ready" | "stopping" | "stopped" | "failed";
export type InstanceOrigin = "connectome" | "elsewhere";

/** One project's RRFlow instance as the native registry tracks it. */
export interface ProjectInstance {
	project: string;
	state: InstanceState;
	origin: InstanceOrigin;
	/** The boundary a start or an attach last reached, or where it failed. */
	stage?: EngramStageName | "stop";
	/** What this state means for this instance. */
	detail: string;
	/** The instance's coordinates once it is ready. */
	engram?: ServedEngram;
	/** The native registry's transition number when this was observed. */
	revision: number;
}

/** One namespace the engine keeps, with the projects in it. */
export interface Namespace {
	name: string;
	created_at: number;
	projects: {
		/** `namespace::project`. */
		served_as: string;
		project_root: string;
		instance_id: string;
		project_present: boolean;
		endpoint: string | null;
		process_id: number | null;
	}[];
}

/** Every tracked instance, as of one native transition number. */
export interface InstanceStatus {
	revision: number;
	instances: ProjectInstance[];
}

export type EngramStageState = "running" | "done" | "skipped" | "failed" | "stopped";

/** One boundary of the serve sequence, reported by the native process as it is reached. */
export interface EngramStage {
	stage: EngramStageName;
	state: EngramStageState;
	detail: string;
}
