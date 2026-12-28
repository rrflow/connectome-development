import { createTheme, type MantineThemeComponents, rem } from "@mantine/core";
import { ACCENT_GRADIENT, PALETTE } from "~/app/frame/palette";

const FIELD = { variant: "filled" };
/** A field that holds names and code, which no dictionary knows. */
const PLAIN_FIELD = { ...FIELD, spellCheck: false };
const ROUND = { radius: "xl", size: "lg" };

/** What each component is when a screen does not say otherwise. */
const DEFAULTS: Record<string, Record<string, unknown>> = {
	ActionIcon: { ...ROUND, variant: "subtle", color: "obsidian" },
	Alert: { variant: "light" },
	Anchor: { c: "rrflow.4" },
	Autocomplete: { ...PLAIN_FIELD, scrollAreaProps: { scrollbars: "y" } },
	Badge: { variant: "light" },
	Button: { radius: "xl", variant: "light" },
	Checkbox: { variant: "gradient" },
	CloseButton: { ...ROUND, variant: "subtle" },
	Drawer: { withCloseButton: false },
	Indicator: { color: "rrflow" },
	InputBase: FIELD,
	Modal: { size: "lg", radius: "sm", withCloseButton: false },
	MultiSelect: FIELD,
	Notification: { variant: "spaced" },
	NumberInput: PLAIN_FIELD,
	Paper: { radius: "xs", withBorder: true },
	PasswordInput: FIELD,
	ScrollArea: { scrollbarSize: 8, scrollbars: "y", type: "scroll" },
	Select: FIELD,
	Switch: { variant: "gradient", withThumbIndicator: false },
	TagsInput: FIELD,
	Textarea: FIELD,
	TextInput: PLAIN_FIELD,
	ThemeIcon: { ...ROUND, variant: "light" },
	Title: { fz: "xl", c: "bright" },
	Tooltip: { radius: "xs" },
};

const components: MantineThemeComponents = Object.fromEntries(
	Object.entries(DEFAULTS).map(([name, defaultProps]) => [name, { defaultProps }]),
);

const sizes = <T extends string>(pixels: Record<T, number>) =>
	Object.fromEntries(
		Object.entries<number>(pixels).map(([name, size]) => [name, rem(size)]),
	) as Record<T, string>;

const heading = (size: number, fontWeight: string) => ({ fontSize: rem(size), fontWeight });

/**
 * Connectome's look: its type, spacing, radii, colours and the defaults of
 * every component. The matching CSS properties are in
 * `src/shared/assets/styles/theme.scss`, the accents in `accent.scss`.
 */
export const THEME = createTheme({
	fontFamily: "'Inter Variable', Inter, system-ui, sans-serif",
	fontFamilyMonospace: "'JetBrains Mono Variable', 'JetBrains Mono', ui-monospace, monospace",
	primaryColor: "obsidian",
	primaryShade: 6,
	colors: PALETTE,
	defaultGradient: ACCENT_GRADIENT,
	defaultRadius: "xs",
	fontSizes: sizes({ xs: 12, sm: 13, md: 14, lg: 16, xl: 18 }),
	spacing: sizes({ xs: 4, sm: 8, md: 12, lg: 16, xl: 24, "2xl": 32, "3xl": 52 }),
	radius: sizes({ xs: 4, sm: 8, md: 12, lg: 20, xl: 30 }),
	headings: {
		fontWeight: "600",
		sizes: {
			h1: heading(32, "700"),
			h2: heading(26, "600"),
			h3: heading(22, "500"),
			h4: heading(18, "500"),
			h5: heading(16, "500"),
			h6: heading(14, "800"),
		},
	},
	components,
});
