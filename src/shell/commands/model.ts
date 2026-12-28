import type { IntentPayload, IntentType } from "../../shared/intents/intents.ts";
import type { PreferenceControl } from "../settings/preferences/model.ts";

/** What choosing a command does. */
export type CommandAction =
	| { type: "launch"; handler: () => void }
	/** Opens an address of this window. */
	| { type: "navigate"; path: string }
	/** Asks whatever does it, opening its view first when it has one. */
	| { type: "intent"; intent: IntentType; payload?: IntentPayload }
	/** Puts text in the palette's search. */
	| { type: "insert"; content: string }
	/** Is changed in the palette's own row. */
	| { type: "preference"; control: PreferenceControl };

export interface Command {
	id: string;
	name: string;
	icon: string;
	action: CommandAction;
	/** The keys it has from the start, or true when it has none but may be given some. */
	binding?: true | string[];
	/** Other words that find it. */
	aliases?: string[];
	/** Runs by its keys or from a menu, and is not offered in the palette. */
	unlisted?: boolean;
	/** Takes the search itself on, so it is offered for any. */
	forward?: boolean;
	/** Cannot be run now, such as an editor's command while no editor is open. */
	disabled?: boolean;
}

export interface CommandCategory {
	name: string;
	/** Whether it is offered only with a search, or only without one. */
	visibility?: "searched" | "unsearched";
	commands: Command[];
}

export const run = (handler: () => void): CommandAction => ({ type: "launch", handler });

export const goTo = (path: string): CommandAction => ({ type: "navigate", path });

export const ask = (intent: IntentType, payload?: IntentPayload): CommandAction => ({
	type: "intent",
	intent,
	payload,
});
