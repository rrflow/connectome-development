import { type UseQueryResult, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { schemaQueryKey } from "~/rrflow/client/schema-views";
import { reconnectDelay } from "~/rrflow/connection/reconnect";
import { isUnreachable } from "~/rrflow/runtime";
import { useIntent } from "~/shell/intents/useIntent";
import { databaseQueryKey } from "../types";

export interface EngineReconnect {
	/** The engine's address answers nothing. */
	unreachable: boolean;
	/** When the next try starts, while the engine is unreachable. */
	nextTryAt: number | null;
}

/**
 * Keeps a project's handshake trying while its engine does not answer, and
 * answers the palette's Reconnect and Refresh schema commands.
 *
 * An unreachable engine is asked again after a wait that doubles up to thirty
 * seconds, with no limit on tries, so a project whose engine was restarted or
 * whose computer slept finds it again without a click. A refusal is not
 * retried: the engine answered, and asking again would only repeat it.
 */
export function useEngineReconnect(
	handshake: UseQueryResult<unknown>,
	sessionKey: string,
): EngineReconnect {
	const queryClient = useQueryClient();
	const unreachable = handshake.isError && isUnreachable(handshake.error);
	const attempt = useRef(0);
	const [nextTryAt, setNextTryAt] = useState<number | null>(null);
	const { refetch, isFetching, isSuccess, errorUpdatedAt } = handshake;

	if (isSuccess && attempt.current !== 0) attempt.current = 0;

	// biome-ignore lint/correctness/useExhaustiveDependencies: each failed try schedules the next
	useEffect(() => {
		if (!unreachable || isFetching) {
			setNextTryAt(null);
			return;
		}
		attempt.current += 1;
		const wait = reconnectDelay(attempt.current);
		setNextTryAt(Date.now() + wait);
		const timer = setTimeout(() => void refetch(), wait);
		return () => clearTimeout(timer);
	}, [unreachable, isFetching, errorUpdatedAt, refetch]);

	useIntent("reconnect-engine", () => {
		attempt.current = 0;
		void refetch();
	});

	useIntent("refresh-schema", () => {
		if (!sessionKey) return;
		void queryClient.invalidateQueries({ queryKey: schemaQueryKey(sessionKey) });
		void queryClient.invalidateQueries({ queryKey: databaseQueryKey(sessionKey) });
	});

	return { unreachable, nextTryAt };
}
