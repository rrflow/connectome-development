import { useEffect } from "react";
import { adapter } from "~/platform/current-adapter";
import { isModKey } from "~/platform/mod-key";
import { useCommands } from "~/shell/commands/CommandsProvider";
import { bindingOf, signatureOf } from "~/shell/commands/keys";

/**
 * Runs the command bound to the keys a person presses, in fields as well. Of
 * two commands with the same keys, the one a person bound themselves runs.
 */
export function useCommandKeys() {
	const { bindings, registry, dispatch } = useCommands();
	useEffect(() => {
		const { platform } = adapter;
		const bySignature = new Map<string, string>();
		for (const [id, binding] of bindings) {
			const signature = signatureOf(binding, platform);
			if (signature && !registry.get(id)?.disabled) bySignature.set(signature, id);
		}
		const pressed = (event: KeyboardEvent) => {
			const binding = bindingOf(event, platform);
			const id = binding && bySignature.get(signatureOf(binding, platform));
			if (!id) return;
			event.preventDefault();
			dispatch(id);
		};
		document.documentElement.addEventListener("keydown", pressed);
		return () => document.documentElement.removeEventListener("keydown", pressed);
	}, [bindings, registry, dispatch]);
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
