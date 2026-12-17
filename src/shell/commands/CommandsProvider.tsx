import { createContext, type PropsWithChildren, useContext, useMemo } from "react";
import { useAbsoluteLocation } from "~/app/router/useLocation";
import { adapter } from "~/platform";
import { useStable } from "~/shared/ui/hooks/useStable";
import { dispatchIntent } from "~/shell/intents/intents";
import { useConfigStore } from "~/shell/stores/config";
import type { Command, CommandCategory } from "./model";
import { useCatalogue } from "./useCatalogue";

interface Commands {
	categories: CommandCategory[];
	/** Every command by its id. */
	registry: Map<string, Command>;
	/** The keys of every command that has any, a person's own after the standard ones. */
	bindings: Map<string, string[]>;
	/** Runs a command, unless it is gone or cannot be run now. */
	dispatch: (id: string) => void;
}

const CommandsContext = createContext<Commands>({
	categories: [],
	registry: new Map(),
	bindings: new Map(),
	dispatch: () => undefined,
});

export const useCommands = () => useContext(CommandsContext);

function registryOf(categories: CommandCategory[]): Map<string, Command> {
	const registry = new Map<string, Command>();
	for (const command of categories.flatMap(({ commands }) => commands)) {
		if (registry.has(command.id)) throw new Error(`Two commands are called "${command.id}"`);
		registry.set(command.id, command);
	}
	return registry;
}

function bindingsOf(registry: Map<string, Command>, own: Record<string, string[]>) {
	const standard = [...registry.values()].flatMap(({ id, binding }): [string, string[]][] =>
		Array.isArray(binding) && !(id in own) ? [[id, binding]] : [],
	);
	const changed = Object.entries(own).filter(([id]) => registry.has(id));
	return new Map([...standard, ...changed]);
}

/** Holds the commands there are now, and runs them. */
export function CommandsProvider({ children }: PropsWithChildren) {
	const categories = useCatalogue();
	const own = useConfigStore((state) => state.keybindings);
	const [, open] = useAbsoluteLocation();
	const registry = useMemo(() => registryOf(categories), [categories]);
	const bindings = useMemo(() => bindingsOf(registry, own), [registry, own]);

	const dispatch = useStable((id: string) => {
		const command = registry.get(id);
		if (!command) return adapter.warn("Commands", `There is no command "${id}"`);
		if (command.disabled) return;
		const { action } = command;
		switch (action.type) {
			case "navigate":
				return open(action.path);
			case "intent":
				return dispatchIntent(action.intent, action.payload);
			case "launch":
				return action.handler();
			// These two act inside the palette, which handles them itself.
			case "insert":
			case "preference":
				return;
		}
	});

	const commands = useMemo(
		() => ({ categories, registry, bindings, dispatch }),
		[categories, registry, bindings],
	);
	return <CommandsContext.Provider value={commands}>{children}</CommandsContext.Provider>;
}
