import { type HotkeyItem, useHotkeys } from "@mantine/hooks";
import { useEffect } from "react";
import { useCommandDispatcher, useCommandKeybinds } from "~/providers/Commands";
import { translateBinding } from "~/providers/Commands/keybindings";
import { isModKey } from "~/shared/util/text/helpers";

/** Runs the command a person bound to the keys they press, in fields as well. */
export function useCommandKeys() {
	const bindings = useCommandKeybinds();
	const dispatch = useCommandDispatcher();
	useHotkeys(
		[...bindings].map(
			([command, binding]): HotkeyItem => [
				translateBinding(binding),
				() => dispatch(command),
				{ preventDefault: true },
			],
		),
		[],
		true,
	);
}

/**
 * Marks the page while Ctrl or Cmd is held, which styles use to show what a
 * click would then open. A key let go in another window is never heard here,
 * so the mark goes when the window loses focus.
 */
export function useModifierMark() {
	useEffect(() => {
		const mark = (held: boolean) => document.body.classList.toggle("mod", held);
		const down = (event: KeyboardEvent) => isModKey(event) && mark(true);
		const up = (event: KeyboardEvent) => isModKey(event) && mark(false);
		const left = () => mark(false);
		window.addEventListener("keydown", down);
		window.addEventListener("keyup", up);
		window.addEventListener("blur", left);
		return () => {
			window.removeEventListener("keydown", down);
			window.removeEventListener("keyup", up);
			window.removeEventListener("blur", left);
			left();
		};
	}, []);
}
