import type { KeyBinding } from "@codemirror/view";
import { executeGraphqlEditorQuery } from "../languages/query";

/*
 * Keymaps of the inherited GraphQL editor. It runs queries through the
 * inherited client (./query), so they are kept apart from the generic keymaps
 * the base editor setup loads on every page.
 */

/**
 * A keymap used to run the editor contents as a GraphQL query
 */
export const runGraphqlQueryKeymap: readonly KeyBinding[] = [
	{ key: "Mod-Enter", run: executeGraphqlEditorQuery },
	{ key: "F9", run: executeGraphqlEditorQuery },
];
