import type { SuccessPayload } from "@rrflow/rrd-client";
import { call } from "~/rrflow/session";

/** The project's Git branches, as the engine read them from its folder. */
export type ProjectBranches = SuccessPayload<"project-branches-read">;
export type ProjectBranch = ProjectBranches["branches"][number];

export const readProjectBranches = (profile: string) =>
	call<ProjectBranches>("rrd_project_branches", { profile });
