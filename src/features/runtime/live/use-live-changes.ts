import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { schemaQueryKey } from "~/rrflow/client/schema-views";
import { reconnectDelay } from "~/rrflow/connection/reconnect";
import type { RrdDatabaseView, RrdLiveEventView, RrdSessionClient } from "~/rrflow/session";
import { databaseQueryKey } from "../types";

/**
 * Changes landing within this window become one step. Research on dynamic
 * graphs favours staged change over continuous motion, and each step costs a
 * full read of the graph.
 */
const BATCH_MS = 2_000;
/** Steps kept for the activity list. */
const HISTORY_LIMIT = 20;
/** How long the records of the latest step stay marked on the graph. */
const CHANGED_MARK_MS = 8_000;

const NONE: ReadonlySet<string> = new Set();

export interface LiveBatch {
	throughCursor: number;
	atUnixMs: number;
	/** `kind:id` of each record or relation the step changed. */
	targets: string[];
}

export type LiveStatus =
	| { state: "connecting" }
	| { state: "live" }
	/** The stream ended for a reason that may pass; it is opened again after a wait. */
	| { state: "reconnecting"; attempt: number; reason: string }
	| { state: "stopped"; reason: string };

export interface LiveChanges {
	status: LiveStatus;
	/** Newest first. */
	batches: LiveBatch[];
	/** What the latest step changed, while it is still marked. */
	changed: ReadonlySet<string>;
}

/**
 * Follows the engine's change stream while the caller is mounted and refreshes
 * the graph after each batch, and the schema when a batch changed it. An idle
 * engine sends nothing and costs nothing. When the stream ends for a reason
 * the engine calls retryable, it is opened again from the last cursor read,
 * with no limit on tries; an end the operator chose, or one the engine calls
 * final, stops it.
 */
export function useLiveChanges(client: RrdSessionClient, sessionKey: string): LiveChanges {
	const queryClient = useQueryClient();
	const [status, setStatus] = useState<LiveStatus>({ state: "connecting" });
	const [batches, setBatches] = useState<LiveBatch[]>([]);
	const [changed, setChanged] = useState<ReadonlySet<string>>(NONE);

	useEffect(() => {
		let active = true;
		let handle: string | null = null;
		let pending: string[] = [];
		let throughCursor = 0;
		let attempt = 0;
		let reopenTimer: ReturnType<typeof setTimeout> | undefined;
		let flushTimer: ReturnType<typeof setTimeout> | undefined;
		let markTimer: ReturnType<typeof setTimeout> | undefined;

		const refresh = () =>
			queryClient.invalidateQueries({ queryKey: databaseQueryKey(sessionKey) });

		const flush = () => {
			flushTimer = undefined;
			const targets = [...new Set(pending)];
			pending = [];
			setBatches((current) =>
				[{ throughCursor, atUnixMs: Date.now(), targets }, ...current].slice(
					0,
					HISTORY_LIMIT,
				),
			);
			setChanged(new Set(targets));
			clearTimeout(markTimer);
			markTimer = setTimeout(() => setChanged(NONE), CHANGED_MARK_MS);
			void refresh();
			if (targets.includes("schema")) {
				void queryClient.invalidateQueries({ queryKey: schemaQueryKey(sessionKey) });
			}
		};

		const onEvent = (event: RrdLiveEventView) => {
			if (!active) return;
			if (event.event === "subscribed") {
				attempt = 0;
				// A reopen resumes after the last cursor this stream reported, so
				// a change committed while it was away still arrives.
				throughCursor = Math.max(throughCursor, event.head_cursor);
				setStatus({ state: "live" });
				// The stream reports only what changes from here on. A graph read
				// before it attached, such as one cached while this tab was closed,
				// misses whatever the engine committed since; so do these attachments.
				const known = queryClient.getQueryData<RrdDatabaseView>(
					databaseQueryKey(sessionKey),
				)?.graph.known_at_cursor;
				if (
					event.reason === "reconnected" ||
					event.reason === "replaced" ||
					(known !== undefined && event.head_cursor > known)
				)
					void refresh();
			} else if (event.event === "changes") {
				pending.push(...event.page.changes.map((change) => change.mutation.target));
				throughCursor = event.through_cursor;
				flushTimer ??= setTimeout(flush, BATCH_MS);
			} else if (event.event === "ended") {
				handle = null;
				const reason = event.message ?? "The live connection was closed.";
				if (event.retryable && event.message !== null) reopen(reason);
				else setStatus({ state: "stopped", reason });
			}
		};

		const open = () =>
			client.openLive({ kind: "changes" }, onEvent, throughCursor || undefined).then(
				(view) => {
					if (active) handle = view.handle;
					else void client.closeLive(view.handle).catch(() => undefined);
				},
				(error: unknown) => {
					if (!active) return;
					// The first open failing is a refusal to show; a reopen
					// failing means the engine is still away, so wait again.
					const reason = error instanceof Error ? error.message : String(error);
					if (attempt > 0) reopen(reason);
					else setStatus({ state: "stopped", reason });
				},
			);

		const reopen = (reason: string) => {
			attempt += 1;
			setStatus({ state: "reconnecting", attempt, reason });
			clearTimeout(reopenTimer);
			reopenTimer = setTimeout(() => {
				if (active) void open();
			}, reconnectDelay(attempt));
		};

		void open();

		return () => {
			active = false;
			clearTimeout(flushTimer);
			clearTimeout(markTimer);
			clearTimeout(reopenTimer);
			if (handle) void client.closeLive(handle).catch(() => undefined);
		};
	}, [client, sessionKey]);

	return { status, batches, changed };
}
