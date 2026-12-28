import { listen } from "@tauri-apps/api/event";
import { info } from "@tauri-apps/plugin-log";
import { getSetting } from "../../config/read.ts";
import { useConfigStore } from "../../config/stores/config.ts";
import type { EngramStage, ProjectInstance } from "../../rrflow/projects/served.ts";
import { useServingStore } from "../../rrflow/projects/serving.ts";
import { outputAllowance } from "./output-allowance";

/** Follows the engines of this computer: how far serving is, what each does, what they print. */
export function followEngines() {
	const takeOutputLine = outputAllowance(() => useConfigStore.getState().settings.serving);
	const print = (line: string) =>
		useServingStore.getState().pushConsoleLine(line, getSetting("serving", "historySize"));

	// Each boundary of the serve sequence, in the order the native process
	// reaches it: install (plan, apply), serve (announced), ready
	// (authenticated). The serving panel explains each one.
	listen<EngramStage>("engram:stage", ({ payload }) => {
		info(`Serve: ${payload.stage} ${payload.state}: ${payload.detail}`);
		useServingStore.getState().pushStage(payload);
		print(`[${payload.stage}] ${payload.detail}`);
	});

	// Each transition of a project's instance, numbered by the native
	// registry, whichever way the instance was started.
	listen<ProjectInstance>("engram:lifecycle", ({ payload }) =>
		useServingStore.getState().applyInstance(payload),
	);

	// The engine's own diagnostic output.
	listen<string>("engram:output", ({ payload }) => {
		if (takeOutputLine()) print(payload);
	});
}
