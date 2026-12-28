import { useClipboard } from "@mantine/hooks";
import { useFeatureFlags } from "../../config/feature-flags.ts";
import { adapter } from "../../platform/current-adapter.ts";

/** Copies what a report of a fault should say about this Connectome. */
export function useVersionCopy() {
	const [flags] = useFeatureFlags();
	const clipboard = useClipboard({ timeout: 1000 });
	const copy = () => {
		const facts = {
			...adapter.dumpDebug(),
			Version: import.meta.env.VERSION,
			Flags: Object.entries(flags)
				.map(([flag, value]) => `${flag}: ${value}`)
				.join(", "),
		};
		const lines = Object.entries(facts).map(([name, value]) => `${name}: ${value}\n`);
		clipboard.copy(lines.join(""));
	};
	return [copy, clipboard] as const;
}
