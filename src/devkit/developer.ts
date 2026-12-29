import type { SuccessPayload } from "@rrflow/rrd-client";
import { call } from "~/rrflow/session";

/** Every developer feature the engine holds a switch for, as it stands. */
export type DeveloperFeaturePage = SuccessPayload<"developer-feature-list">;
export type DeveloperFeatureState = DeveloperFeaturePage["features"][number];
export type DeveloperFeatureResult = SuccessPayload<"developer-feature-set">;
/** The project's Git branches, as the engine read them from its folder. */
export type ProjectBranches = SuccessPayload<"project-branches-read">;
export type ProjectBranch = ProjectBranches["branches"][number];
/** What the engine process has measured of its own work since it started. */
export type MetricSnapshot = SuccessPayload<"metrics-read">;
export type DurationHistogram = MetricSnapshot["writer_slot"]["wait"];

export const readDeveloperFeatures = (profile: string) =>
	call<DeveloperFeaturePage>("rrd_developer_features", { profile });

export const setDeveloperFeature = (profile: string, feature: DeveloperFeatureState, on: boolean) =>
	call<DeveloperFeatureResult>("rrd_developer_feature_set", {
		profile,
		request: { feature: feature.feature, enabled: on, expected_revision: feature.revision },
	});

export const readProjectBranches = (profile: string) =>
	call<ProjectBranches>("rrd_project_branches", { profile });

export const readMetrics = (profile: string) => call<MetricSnapshot>("rrd_metrics", { profile });
