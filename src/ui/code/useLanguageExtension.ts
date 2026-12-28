import { json } from "@codemirror/lang-json";
import type { Extension } from "@codemirror/state";
import { useEffect, useMemo, useState } from "react";

/** Languages already loaded, shared by every block, so later blocks colour from their first frame. */
const loaded = new Map<string, Extension | null>();

/**
 * Loads what colours `lang`, or null when nothing does. rrflowQL comes from
 * the one rrflowQL editor; every other language comes from `./languages`.
 * Both are loaded on demand: a page that shows only plain or JSON blocks, such
 * as the error dialog every RRFlow page can open, loads neither.
 */
async function loadLanguage(lang: string): Promise<Extension | null> {
	if (lang === "rrflowql") {
		// Read as a script: a single query reads the same, and saved scripts keep their notes.
		return (await import("../../editor/rrflowql/codemirror/language.ts")).rrflowql({
			script: true,
		});
	}
	const { CODE_LANGUAGES } = await import("./languages");
	return Object.hasOwn(CODE_LANGUAGES, lang) ? CODE_LANGUAGES[lang] : null;
}

/**
 * The highlighting extensions for `lang`: none while a language is loading for
 * the first time, nor for a name nothing colours, which is shown as plain text.
 */
export function useLanguageExtension(lang: string | undefined) {
	const name = lang?.toLowerCase();
	const [, setArrived] = useState(0);

	useEffect(() => {
		if (name === undefined || name === "json" || loaded.has(name)) {
			return;
		}

		let active = true;

		loadLanguage(name).then((language) => {
			loaded.set(name, language);
			if (active) {
				setArrived((count) => count + 1);
			}
		});

		return () => {
			active = false;
		};
	}, [name]);

	const language =
		name === undefined ? null : name === "json" ? null : (loaded.get(name) ?? null);
	return useMemo(
		() => (name === "json" ? [json()] : language ? [language] : []),
		[name, language],
	);
}
