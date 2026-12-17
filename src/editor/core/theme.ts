import { HighlightStyle, syntaxHighlighting, type TagStyle } from "@codemirror/language";
import { type Tag, tags as t, tagHighlighter } from "@lezer/highlight";
import type { ColorScheme } from "~/shared/ui/theme/useColorScheme";
import type { SyntaxTheme } from "~/shell/config/model/settings";

/** The parts of code that are told apart by colour. */
const PARTS = {
	operator: t.operator,
	string: t.string,
	comment: t.comment,
	number: t.number,
	property: t.propertyName,
	variable: t.variableName,
	table: t.className,
	keyword: [t.keyword, t.operator],
	plain: [t.punctuation, t.name],
	constant: [t.typeName, t.null, t.bool, t.literal],
	function: t.function(t.name),
} satisfies Record<string, Tag | Tag[]>;

type Colors = Partial<Record<keyof typeof PARTS, string>>;

/** The colours of each syntax theme Settings offers, for both looks. */
const COLORS: Record<SyntaxTheme, Record<ColorScheme, Colors>> = {
	default: {
		light: {
			string: "#00a547",
			comment: "#737e98",
			number: "#00b3d0",
			variable: "#b82e2e",
			table: "#0084FF",
			keyword: "#b84d00",
			plain: "#000000",
			constant: "#0f6b73",
			function: "#8f3b00",
		},
		dark: {
			string: "#00ff6e",
			comment: "#737e98",
			number: "#00DBFF",
			variable: "#ffd000",
			table: "#0084FF",
			keyword: "#ec7f3a",
			plain: "#ffffff",
			constant: "#5fc4cb",
			function: "#ffbe94",
		},
	},
	vivid: {
		light: {
			string: "#00a547",
			comment: "#737e98",
			property: "#b80000",
			table: "#0097ff",
			variable: "#0f5c63",
			keyword: "#b84d00",
			plain: "#000000",
			constant: "#0f6b73",
			function: "#8f3b00",
			number: "#8f3b00",
		},
		dark: {
			string: "#00ff6e",
			comment: "#737e98",
			property: "#e06c75",
			table: "#00d1ff",
			variable: "#ffd000",
			keyword: "#ec7f3a",
			plain: "#ffffff",
			constant: "#5fc4cb",
			function: "#ffbe94",
			number: "#ffbe94",
		},
	},
};

const stylesOf = (colors: Colors): TagStyle[] =>
	(Object.keys(colors) as (keyof typeof PARTS)[]).map((part) => ({
		tag: PARTS[part],
		color: colors[part],
	}));

const made = new Map<Colors, HighlightStyle>();

/** Colours an editor's code. */
export function editorColors(scheme: ColorScheme, theme: SyntaxTheme) {
	const colors = COLORS[theme][scheme];
	let style = made.get(colors);
	if (!style) {
		style = HighlightStyle.define(stylesOf(colors), { themeType: scheme });
		made.set(colors, style);
	}
	return syntaxHighlighting(style, { fallback: true });
}

/** Names each part of code by its colour, for code that is copied with its colours. */
export const colorNames = (scheme: ColorScheme, theme: SyntaxTheme) =>
	tagHighlighter(
		stylesOf(COLORS[theme][scheme]).map(({ tag, color }) => ({ tag, class: String(color) })),
	);
