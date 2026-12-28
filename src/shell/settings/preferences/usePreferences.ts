import { useMemo } from "react";
import { useFeatureFlags } from "../../../config/feature-flags.ts";
import { isDesktop } from "../../../platform/current-adapter.ts";
import { DIAGRAM } from "./diagram";
import { EDITORS } from "./editors";
import { GENERAL } from "./general";
import type { PreferenceSection } from "./model";

const SECTIONS: PreferenceSection[] = [...GENERAL, ...EDITORS, DIAGRAM];

/** Every preference that can be set here, by section. */
export function usePreferences(): PreferenceSection[] {
	const [{ themes, syntax_themes }] = useFeatureFlags();
	return useMemo(() => {
		const flags = { themes, syntax_themes };
		return SECTIONS.map((section) => ({
			...section,
			preferences: section.preferences.filter(
				({ desktop, flag }) => (isDesktop || !desktop) && (!flag || flags[flag]),
			),
		})).filter(({ preferences }) => preferences.length > 0);
	}, [themes, syntax_themes]);
}
