import type { IntentPayload, IntentType } from "~/shared/util/platform/intents";

/** Create a launch command */
export const launch = (handler: () => void) => ({ type: "launch", handler }) as const;

/** Create an intent command */
export const intent = (intent: IntentType, payload?: IntentPayload) =>
	({ type: "intent", intent, payload }) as const;
