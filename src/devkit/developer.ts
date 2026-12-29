import type { SuccessPayload } from "@rrflow/rrd-client";
import { call } from "~/rrflow/session";

/** Every developer feature the engine holds a switch for, as it stands. */
export type DeveloperFeaturePage = SuccessPayload<"developer-feature-list">;
export type DeveloperFeatureState = DeveloperFeaturePage["features"][number];
export type DeveloperFeatureResult = SuccessPayload<"developer-feature-set">;
/** The project's Git branches, as the engine read them from its folder. */
export type ProjectBranches = SuccessPayload<"project-branches-read">;
export type ProjectBranch = ProjectBranches["branches"][number];

export const readDeveloperFeatures = (profile: string) =>
	call<DeveloperFeaturePage>("rrd_developer_features", { profile });

export const setDeveloperFeature = (profile: string, feature: DeveloperFeatureState, on: boolean) =>
	call<DeveloperFeatureResult>("rrd_developer_feature_set", {
		profile,
		request: { feature: feature.feature, enabled: on, expected_revision: feature.revision },
	});

export const readProjectBranches = (profile: string) =>
	call<ProjectBranches>("rrd_project_branches", { profile });

// The engine's measurements are read by the Engine area too, so they live with the engine's client.
export { type DurationHistogram, type MetricSnapshot, readMetrics } from "~/rrflow/metrics";
