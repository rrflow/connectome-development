import { Prec } from "@codemirror/state";
import { type EditorView, keymap, scrollPastEnd } from "@codemirror/view";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { getSetting } from "~/config/read";
import { recordLinks } from "~/editor/core/record-links";
import {
	rrflowqlFieldCompletion,
	rrflowqlFunctionCompletion,
	rrflowqlParameterCompletion,
	rrflowqlSourceCompletion,
} from "~/editor/rrflowql/codemirror/complete";
import { rrflowql } from "~/editor/rrflowql/codemirror/language";
import { rrflowqlLinting } from "~/editor/rrflowql/codemirror/lint";
import { getScriptQueryRange } from "~/editor/rrflowql/codemirror/range";
import { useEditorStore } from "~/features/query/editor/state/editors";
import { parseParameters, sourceKinds, sourceProperties } from "~/rrflow/client/query-parameters";
import { parseReference } from "~/rrflow/client/references";
import { schemaQueryKey } from "~/rrflow/client/schema-views";
import { functionsQueryKey, readFunctions } from "~/rrflow/functions/calls";
import { callableFunctions } from "~/rrflow/functions/catalogue";
import type { RrdSchemaView } from "~/rrflow/session";
import { useStable } from "~/shared/hooks/useStable";
import { useInspector } from "~/ui/inspector/store";
import { useQueryWorkspace } from "./useQueryWorkspace";
import { useStoredParameterNames } from "./useStoredParameterNames";

const SCRIPT = { script: true };

/** The Editors preferences, read each time a completion is asked for. */
const suggestKinds = () => getSetting("behavior", "tableSuggest");
const suggestParameters = () => getSetting("behavior", "variableSuggest");

/** Opens the record a reference in the script names. */
function openRecord(link: string) {
	const reference = parseReference(link);
	if (reference) useInspector.getState().inspect(reference);
}

const markValid = (problem: string) => useEditorStore.getState().setQueryValid(problem === "");

/** Selects the query the cursor is in. */
function selectQuery(view: EditorView) {
	const range = getScriptQueryRange(view, view.state.selection.main.head);
	if (range) view.dispatch({ selection: { anchor: range[0], head: range[1] } });
	return true;
}

const KEYS = Prec.highest(
	keymap.of([
		// Runs through the window's "Run query" command, wherever the focus is;
		// here it only stops the base keymap inserting a blank line.
		{ key: "Mod-Enter", run: () => true },
		{ key: "Mod-e", run: selectQuery },
	]),
);

/**
 * rrflowQL in the editor: highlighting, checking, links to records, and
 * completion from this project's own kinds, properties and parameters.
 */
export function useScriptLanguage(variables: string) {
	const { client, schema, sessionKey } = useQueryWorkspace();
	const stored = useStoredParameterNames(client, sessionKey);
	// The same read the Explorer and the designer make, under the same key.
	const declared = useQuery<RrdSchemaView | undefined>({
		queryKey: schemaQueryKey(sessionKey),
		queryFn: () => client?.schema(),
		enabled: Boolean(client),
		retry: false,
	});

	// The Functions view's read, under its key; without the permission there are none.
	const functions = useQuery({
		queryKey: functionsQueryKey(sessionKey),
		queryFn: () => readFunctions(client?.profile ?? ""),
		enabled: Boolean(client),
		retry: false,
	});
	const callable = useStable(() => (functions.data ? callableFunctions(functions.data) : []));

	const kinds = useStable(() => sourceKinds(schema?.tables ?? []));
	const properties = useMemo(
		() => sourceProperties(declared.data?.tables ?? []),
		[declared.data],
	);
	const readProperties = useStable(() => properties);
	const parameters = useStable(() => {
		const typed = parseParameters(variables);
		return [...new Set([...(typed.ok ? Object.keys(typed.parameters) : []), ...stored])];
	});

	// Built once: what each completion reads is current whenever it is asked.
	return useMemo(
		() => [
			rrflowql(SCRIPT),
			rrflowqlLinting(markValid, SCRIPT),
			recordLinks(openRecord),
			rrflowqlSourceCompletion(kinds, suggestKinds),
			rrflowqlParameterCompletion(parameters, suggestParameters),
			rrflowqlFieldCompletion(readProperties),
			rrflowqlFunctionCompletion(callable),
			KEYS,
			scrollPastEnd(),
		],
		[],
	);
}
