/**
 * Who may sign in to this project's engine and what they may do, read and
 * changed through the native layer (`rrd_access` and its siblings, the engine's
 * `access-read`, `access-preview` and `access-apply` operations).
 */
import type { SuccessPayload } from "@rrflow/rrd-client";
import { call } from "~/rrflow/session";
import type { AccessChange } from "./changes.ts";
import type { RrdAccess } from "./snapshot.ts";

export type AccessChangeResult = SuccessPayload<"access-apply">;

export const readAccess = (profile: string) => call<RrdAccess>("rrd_access", { profile });

/** What the changes would leave; the engine stores nothing. */
export const previewAccess = (
	profile: string,
	expected_revision: number,
	changes: AccessChange[],
) =>
	call<AccessChangeResult>("rrd_access_preview", {
		profile,
		request: { expected_revision, changes },
	});

/** Stores the changes as the next revision: all of them or none. */
export const applyAccess = (profile: string, expected_revision: number, changes: AccessChange[]) =>
	call<AccessChangeResult>("rrd_access_apply", {
		profile,
		request: { expected_revision, changes },
	});
