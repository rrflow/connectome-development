import type { SuccessPayload } from "@rrflow/rrd-client";
import { call } from "./session";

/** What the engine process has measured of its own work since it started. */
export type MetricSnapshot = SuccessPayload<"metrics-read">;
export type DurationHistogram = MetricSnapshot["writer_slot"]["wait"];

/** Needs the engine's `diagnostics_read` permission; refused otherwise. */
export const readMetrics = (profile: string) => call<MetricSnapshot>("rrd_metrics", { profile });
