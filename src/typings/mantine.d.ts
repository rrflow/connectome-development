import type { DefaultMantineColor, MantineColorsTuple } from "@mantine/core";

declare module "@mantine/core" {
	/** The colours of `shared/ui/theme/palette.ts` beside the library's own. */
	export interface MantineThemeColorsOverride {
		colors: Record<"rrflow" | "obsidian" | DefaultMantineColor, MantineColorsTuple>;
	}
}
