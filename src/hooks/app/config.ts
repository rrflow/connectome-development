import type { Category, Settings } from "~/shared/util/config/config";
import { useConfigStore } from "~/shell/stores/config";
import { useStable } from "../state/stable";

/** One saved setting, and how to change it. */
export function useSetting<C extends Category, K extends keyof Settings<C>>(category: C, key: K) {
	const value = useConfigStore((state) => (state.settings[category] as Settings<C>)[key]);
	const setValue = useStable((next: Settings<C>[K]) =>
		useConfigStore
			.getState()
			.updateSettings(category, { [key]: next } as unknown as Partial<Settings<C>>),
	);
	return [value, setValue] as const;
}
