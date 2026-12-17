import { useEffect } from "react";
import { useEventSubscription } from "~/shared/ui/hooks/event-bus";
import { useStable } from "~/shared/ui/hooks/useStable";
import { IntentEvent } from "./events";
import { consumeIntent, type IntentPayload, type IntentType } from "./intents";

/** Does what is asked of the window under one name, also what was asked before this was on screen. */
export function useIntent(type: IntentType, handler: (payload: IntentPayload) => void) {
	const answer = useStable(() => {
		for (let asked = consumeIntent(type); asked; asked = consumeIntent(type)) {
			handler(asked.payload ?? {});
		}
	});
	useEffect(() => answer(), []);
	useEventSubscription(IntentEvent, answer);
}
