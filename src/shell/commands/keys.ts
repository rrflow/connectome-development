import type { Platform } from "../../platform/adapter.ts";

/**
 * The keys a command is bound to. A binding is a list: the keys held, then the
 * one pressed. `mod` is Command on a Mac and Control elsewhere, so one binding
 * serves every system.
 *
 * A key has one name here, whether it was written in the catalogue, recorded by
 * a person or just pressed: the letter it types, and otherwise the key itself
 * (`7`, `comma`, `arrowup`). Letters go by what they type because layouts move
 * them; other keys go by their place because Shift and Alt change what they type.
 */
const HELD = ["ctrl", "meta", "alt", "shift"] as const;

type Held = (typeof HELD)[number];

/** Names a saved binding or a browser may use for the same key. */
const SAME: Record<string, string> = {
	",": "comma",
	".": "period",
	"-": "minus",
	"=": "equal",
	"/": "slash",
	" ": "space",
	esc: "escape",
	return: "enter",
	numpadenter: "enter",
};

const SIGNS: Record<string, string> = {
	comma: ",",
	period: ".",
	minus: "-",
	equal: "=",
	slash: "/",
	backslash: "\\",
	semicolon: ";",
	quote: "'",
	backquote: "`",
	bracketleft: "[",
	bracketright: "]",
	arrowup: "↑",
	arrowdown: "↓",
	arrowleft: "←",
	arrowright: "→",
};

const modOn = (platform: Platform): Held => (platform === "darwin" ? "meta" : "ctrl");

function nameOf(key: string): string {
	const name = key.trim().toLowerCase();
	return SAME[name] ?? name.replace(/^(?:key|digit)(?=.$)/, "");
}

export type KeyPress = Pick<
	KeyboardEvent,
	"key" | "code" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey"
> &
	Partial<Pick<KeyboardEvent, "getModifierState">>;

/** The binding a key press makes, or null while only Control and its like are held. */
export function bindingOf(event: KeyPress, platform: Platform): string[] | null {
	// A browser filling a form in sends presses of no key.
	if (!event.key) return null;
	// AltGr types a character, though Windows reports it as Control and Alt.
	if (event.getModifierState?.("AltGraph")) return null;
	if (/^(?:control|shift|alt|altgraph|meta|os)/i.test(event.key)) return null;
	const pressed = /^[a-z]$/i.test(event.key) ? event.key : event.code || event.key;
	const held: Record<Held, boolean> = {
		ctrl: event.ctrlKey,
		meta: event.metaKey,
		alt: event.altKey,
		shift: event.shiftKey,
	};
	const mod = modOn(platform);
	return [
		...(held[mod] ? ["mod"] : []),
		...HELD.filter((key) => key !== mod && held[key]),
		nameOf(pressed),
	];
}

/** One text for every way of writing the same keys on this system. Empty for none. */
export function signatureOf(binding: readonly string[], platform: Platform): string {
	const names = binding.map((key) => (key === "mod" ? modOn(platform) : nameOf(key)));
	const held = HELD.filter((key) => names.includes(key));
	const pressed = names.filter((name) => !HELD.some((key) => key === name));
	return [...held, ...pressed].join("+");
}

/** What is printed on a key of this system's keyboard. */
export function labelOf(key: string, platform: Platform): string {
	const name = key === "mod" ? modOn(platform) : nameOf(key);
	if (name === "meta") {
		return { darwin: "Command", windows: "Win", linux: "Meta" }[platform];
	}
	return SIGNS[name] ?? name.charAt(0).toUpperCase() + name.slice(1);
}
