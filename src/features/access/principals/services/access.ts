/**
 * Who may sign in to this project's engine and what they may do, read and
 * changed through the native layer (`rrd_access` and its siblings, the engine's
 * `access-read`, `access-preview` and `access-apply` operations).
 */
import type { SuccessPayload } from "@rrflow/rrd-client";
import { call } from "../../../../rrflow/session.ts";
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

/**
 * Sets a principal's password, or with `apply` false asks what that would
 * leave. The native layer turns the password into a verifier; the engine is
 * never sent the password.
 */
export const setPassword = (
	profile: string,
	expected_revision: number,
	principal_id: string,
	password: string,
	apply: boolean,
) =>
	call<AccessChangeResult>("rrd_access_set_password", {
		profile,
		request: { expected_revision, principal_id, password, apply },
	});
