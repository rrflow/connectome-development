/**
 * Who may sign in to this project's engine and what they may do, read through
 * the native layer (`rrd_access`, the engine's `access-read` operation).
 */
import { call } from "~/rrflow/session";
import type { RrdAccess } from "./snapshot.ts";

export const readAccess = (profile: string) => call<RrdAccess>("rrd_access", { profile });
