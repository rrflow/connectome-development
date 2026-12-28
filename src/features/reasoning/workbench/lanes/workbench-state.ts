import type {
	ConnectionWorkbenchState,
	WorkbenchDatasetTemplate,
	WorkbenchLearningTrigger,
} from "../../../../config/model/workbench.ts";
import { parseTemplateImport } from "../templates/template-interchange.ts";

/**
 * What a workbench profile keeps, read and written without a screen: the
 * state a connection saves, the template file a person exports and imports,
 * and the defaults those fill. Ids come from the caller, so the same input
 * gives the same result under test.
 */
export type NewId = () => string;

export function manualTrigger(newId: NewId): WorkbenchLearningTrigger {
	return { id: newId(), kind: "manual", description: "Run on operator command." };
}

export function toStringArray(value: unknown): string[] {
	if (!Array.isArray(value)) return [];
	return value
		.filter((entry: unknown): entry is string => typeof entry === "string")
		.map((entry) => entry.trim())
		.filter((entry) => entry.length > 0);
}

export type TemplateImportOutcome = { templates: WorkbenchDatasetTemplate[] } | { error: string };

/**
 * What an import does once its file has been read. Reading takes time, so
 * the workbench is looked at again now: `latest` is what the connection
 * holds at this moment, and `current` says whether the person is still in
 * the workbench the import was started in. An import whose workbench is
 * gone writes nothing, and the imported templates go in front of the ones
 * the connection has now, not the ones it had when the import began.
 */
export function finishTemplateImport(
	parsed: unknown,
	latest: ConnectionWorkbenchState | null,
	current: boolean,
	newId: NewId,
): TemplateImportOutcome {
	if (!current || !latest) {
		return { error: "Workbench context changed; import stopped." };
	}
	try {
		const imported = parseTemplateImport(parsed, newId);
		return { templates: [...imported, ...latest.templates] };
	} catch (error) {
		return {
			error:
				error instanceof Error ? error.message : "Invalid or unsupported template export.",
		};
	}
}

/** What a connection's workbench holds; one that has none yet is empty. */
export const workbenchOf = (state?: ConnectionWorkbenchState): ConnectionWorkbenchState => ({
	workbenches: [],
	activeWorkbenchId: undefined,
	receipts: [],
	templates: [],
	linkedPaths: [],
	remoteSources: [],
	...state,
});
