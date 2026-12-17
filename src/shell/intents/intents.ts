import type { IntentTarget } from "~/shared/types";
import { IntentEvent, NavigateViewEvent } from "./events";

/** Where each thing that can be asked of the window is done: one view, or any. */
const INTENTS = {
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
	"new-query": "query/editor",
	"close-query": "query/editor",
	"run-query": "query/editor",
	"save-query": "query/editor",
	"format-query": "query/editor",
	"toggle-variables": "query/editor",
	"infer-variables": "query/editor",
	"open-saved-queries": "query/editor",
	"open-query-history": "query/editor",
	"explore-table": "knowledge/tables",
} satisfies Record<string, IntentTarget | null>;

export type IntentType = keyof typeof INTENTS;
export type IntentPayload = Record<string, string>;

export interface Intent {
	type: IntentType;
	payload?: IntentPayload;
}

const isIntent = (type: string): type is IntentType => Object.hasOwn(INTENTS, type);

/** Asked for, and not yet taken by what does it: its view may still be opening. */
const waiting: Intent[] = [];

/** Asks the window for something, opening the view that does it. */
export function dispatchIntent(type: IntentType, payload?: IntentPayload) {
	waiting.push({ type, payload });
	const view = INTENTS[type];
	if (view) NavigateViewEvent.dispatch(view);
	IntentEvent.dispatch(null);
}

/** Takes the oldest request of one type, if there is one. */
export function consumeIntent(type: IntentType): Intent | null {
	const at = waiting.findIndex((intent) => intent.type === type);
	return at < 0 ? null : (waiting.splice(at, 1)[0] ?? null);
}

/** Asks for what a link names: `explore-table:table=document,mode=raw`. */
export function handleIntentRequest(request: string) {
	const [type = "", ...rest] = request.split(":");
	if (!isIntent(type)) return;
	const payload: IntentPayload = {};
	for (const part of rest.join(":").split(",")) {
		const [key, ...value] = part.split("=");
		if (key) payload[key] = value.join("=");
	}
	dispatchIntent(type, payload);
}
