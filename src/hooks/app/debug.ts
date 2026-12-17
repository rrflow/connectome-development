import { useClipboard } from "@mantine/hooks";
import { adapter } from "~/platform";
import { useFeatureFlags } from "~/shell/config/feature-flags";
import { useStable } from "../state/stable";

export function useVersionCopy() {
	const [flags] = useFeatureFlags();
	const clipboard = useClipboard({ timeout: 1000 });

	const copy = useStable(async () => {
		const debugData = {
			...adapter.dumpDebug(),
			Version: import.meta.env.VERSION,
			Flags: Object.entries(flags)
				.map(([key, value]) => `${key}: ${value}`)
				.join(", "),
		};

		const debugText = Object.entries(debugData).reduce((acc, [key, value]) => {
			return `${acc}${key}: ${value}\n`;
		}, "");

		clipboard.copy(debugText);
	});

	return [copy, clipboard] as const;
}
