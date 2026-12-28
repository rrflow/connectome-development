import { invoke } from "@tauri-apps/api/core";
import { useConfigStore } from "~/config/stores/config";

/** What a deleted path held, in the engine's words. */
export type DeletedKind = "data" | "backups" | "restores" | "credentials" | "records";

/** What the engine would delete of a project, and what it would keep. */
export interface ProjectDeletionPlan {
	/** The project's whole name, which a person types to delete it. */
	name: string;
	project_root: string;
	with_backups: boolean;
	deleted: { kind: DeletedKind; relative_path: string; files: number; bytes: number }[];
	kept: { relative_path: string; reason: string }[];
	plan_sha256: string;
}

const ask = <T>(command: string, request: Record<string, unknown>) =>
	invoke<T>(command, {
		executable: useConfigStore.getState().settings.serving.executable,
		...request,
	});

/** Asks the engine what deleting a stopped project would do. Nothing is changed. */
export const planProjectDeletion = (project: string, withBackups: boolean) =>
	ask<ProjectDeletionPlan>("rrd_project_deletion_plan", { project, withBackups });

/** Deletes exactly what `plan` names, for good. The engine refuses any other name. */
export const deleteProjectData = (project: string, plan: ProjectDeletionPlan, name: string) =>
	ask<unknown>("rrd_project_delete", { project, plan, name });
