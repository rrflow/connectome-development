import type { Option } from "~/shared/ui/controls/option";
import type { ConnectomeSettings } from "~/shell/config/model/settings";

/** The two groups of settings a person sets one by one. */
type Group = "appearance" | "behavior";

type KeysHolding<G extends Group, V> = {
	[K in keyof ConnectomeSettings[G]]-?: ConnectomeSettings[G][K] extends V ? K : never;
}[keyof ConnectomeSettings[G]];

/** Where a setting that holds a `V` is kept. */
export type SettingPath<V> = {
	[G in Group]: { group: G; key: KeysHolding<G, V> };
}[Group];

/** How a setting is changed, and everything its field has to know. */
export type PreferenceControl =
	| { kind: "toggle"; setting: SettingPath<boolean> }
	| { kind: "number"; setting: SettingPath<number>; min: number; max?: number }
	| { kind: "choice"; setting: SettingPath<string>; options: Option[] }
	/** A choice between numbers, such as zoom levels. */
	| { kind: "step"; setting: SettingPath<number>; options: Option[] };

export interface Preference {
	id: string;
	name: string;
	description: string;
	control: PreferenceControl;
	/** Only where there is a window of one's own. */
	desktop?: boolean;
	/** Only while this feature flag is on. */
	flag?: "themes" | "syntax_themes";
}

export interface PreferenceSection {
	id: string;
	name: string;
	preferences: Preference[];
}
