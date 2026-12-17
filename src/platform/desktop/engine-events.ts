import { listen } from "@tauri-apps/api/event";
import { info } from "@tauri-apps/plugin-log";
import type { EngramStage, ProjectInstance } from "~/shared/types";
import { getSetting } from "~/shell/config/read";
import { useConfigStore } from "~/shell/stores/config";
import { useDatabaseStore } from "~/stores/database";
import { outputAllowance } from "./output-allowance";

/** Follows the engines of this computer: how far serving is, what each does, what they print. */
export function followEngines() {
	const takeOutputLine = outputAllowance(() => useConfigStore.getState().settings.serving);
	const print = (line: string) =>
		useDatabaseStore.getState().pushConsoleLine(line, getSetting("serving", "historySize"));

	// Each boundary of the serve sequence, in the order the native process
	// reaches it: install (plan, apply), serve (announced), ready
	// (authenticated). The serving panel explains each one.
	listen<EngramStage>("engram:stage", ({ payload }) => {
		info(`Serve: ${payload.stage} ${payload.state}: ${payload.detail}`);
		useDatabaseStore.getState().pushStage(payload);
		print(`[${payload.stage}] ${payload.detail}`);
	});

	// Each transition of a project's instance, numbered by the native
	// registry, whichever way the instance was started.
	listen<ProjectInstance>("engram:lifecycle", ({ payload }) =>
		useDatabaseStore.getState().applyInstance(payload),
	);

	// The engine's own diagnostic output.
	listen<string>("engram:output", ({ payload }) => {
		if (takeOutputLine()) print(payload);
	});
}
