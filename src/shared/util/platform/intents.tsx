import type { IntentTarget } from "~/shared/types";
import { IntentEvent, NavigateViewEvent } from "./global-events";

const INTENT_REGISTRY = {
	"open-command-palette": null,
	"open-connections": null,
	"open-settings": null,
	"toggle-serving": null,
	"reconnect-engine": null,
	"refresh-schema": null,
	"open-serving-console": null,
	"open-highlight-tool": null,
	"increase-window-scale": null,
	"decrease-window-scale": null,
	"increase-editor-scale": null,
	"decrease-editor-scale": null,
	"toggle-pinned": null,
	"new-query": "workbench/query",
	"close-query": "workbench/query",
	"run-query": "workbench/query",
	"save-query": "workbench/query",
	"format-query": "workbench/query",
	"toggle-variables": "workbench/query",
	"infer-variables": "workbench/query",
	"open-saved-queries": "workbench/query",
	"open-query-history": "workbench/query",
	"explore-table": "knowledge/tables",
} satisfies IntentMap;

export type IntentType = keyof typeof INTENT_REGISTRY;
export type IntentPayload = Record<string, string>;
export type IntentMap = Record<string, IntentTarget | null>;

export interface Intent<T extends IntentType> {
	type: T;
	payload?: IntentPayload;
}

/**
 * Returns whether the given type is a valid intent
 */
export function isIntent(type: string): type is IntentType {
	return Object.keys(INTENT_REGISTRY).includes(type);
}

/**
 * Returns the view applicable to a given intent type
 */
export function getIntentView(type: IntentType) {
	return INTENT_REGISTRY[type];
}

/**
 * Process an intent URL with support for view paths
 */
export function handleIntentRequest(intentStr: string) {
	const [type, ...args] = intentStr.split(":");

	if (isIntent(type)) {
		const payload = (args.join(":") || "").split(",").reduce((acc, arg) => {
			const [key, value] = arg.split("=");
			acc[key] = value;
			return acc;
		}, {} as any);

		dispatchIntent(type, payload);
	}
}

const INTENT_BUFFER: Intent<IntentType>[] = [];

/**
 * Dispatch an intent with the specified payload
 *
 * @param intent The intent type to dispatch
 * @param payload Optional payload
 */
export function dispatchIntent(intent: IntentType, payload?: IntentPayload) {
	const view = getIntentView(intent);

	INTENT_BUFFER.push({ type: intent, payload });

	if (view) {
		NavigateViewEvent.dispatch(view);
	}

	IntentEvent.dispatch(null);
}

/**
 * Consume the next intent of the specified type
 */
export function consumeIntent(type: IntentType) {
	const index = INTENT_BUFFER.findIndex((intent) => intent.type === type);

	if (index !== -1) {
		const [intent] = INTENT_BUFFER.splice(index, 1);
		return intent;
	}

	return null;
}
