/*
 * Everything this window saves, in one description: the types come from it,
 * what is not saved yet has its default here, and what is read back is held to
 * it. Pure, so `scripts/test-config-model.mjs` checks it without a window.
 */
import { type } from "arktype";
import type { FeatureFlagMap } from "../feature-flags.ts";
import { Connection } from "./connection.ts";
import { SavedQuery } from "./queries.ts";
import { Settings } from "./settings.ts";

/** Raised when an earlier Connectome could not read what this one saves. */
export const CONFIG_VERSION = 3;

const DesignerPanel = type("'general' | 'fields' | 'writes' | 'statement'");

const Config = type({
	configVersion: type("number").default(CONFIG_VERSION),
	connections: Connection.array().default(() => []),
	savedQueries: SavedQuery.array().default(() => []),
	settings: Settings.default(() => Settings.assert({})),
	/** Shortcuts a person chose over a command's own, by the command. */
	keybindings: type("Record<string, string[]>").default(() => ({})),
	featureFlags: type("Record<string, boolean>")
		.as<Partial<FeatureFlagMap>>()
		.default(() => ({})),
	/** The address the window was left at. */
	activeResource: "string = '/overview'",
	/** The update that was last offered, so it is offered once. */
	lastPromptedVersion: "string | null = null",
	/** The latest searches of the command palette. */
	commandHistory: type("string[]").default(() => []),
	/** The sections of the table designer that are open. */
	openDesignerPanels: DesignerPanel.array().default(() => ["general", "fields"]),
}).onUndeclaredKey("delete");

export type ConnectomeConfig = typeof Config.infer;
export type DesignerPanel = typeof DesignerPanel.infer;

/** The configuration before anything was chosen. */
export const createBaseConfig = (): ConnectomeConfig => Config.assert({});

export interface ReadConfig {
	config: ConnectomeConfig;
	/** What could not be read, each in words; its default stands in its place. */
	unread: string[];
}

/** Takes out the value at `path`, or the nearest thing around it that can be. */
function takeOut(root: object, path: readonly PropertyKey[]) {
	let at = path.length;
	while (at > 0) {
		const holder = path
			.slice(0, at - 1)
			.reduce<unknown>((held, key) => (held as Record<PropertyKey, unknown>)[key], root);
		const key = path[at - 1];
		if (Array.isArray(holder)) {
			holder.splice(Number(key), 1);
			return;
		}
		if (Object.hasOwn(holder as object, key)) {
			Reflect.deleteProperty(holder as object, key);
			return;
		}
		// It is missing where it has to be, so what should hold it is of no use.
		at -= 1;
	}
}

/**
 * The saved configuration, held to the description. What is missing has its
 * default, and what nothing reads is left out, except in a project's workbench,
 * whose templates may hold a person's own data. A value that cannot be read
 * gives way to its default, or takes the one connection, tab or query with it
 * that is nothing without it, and never anything around that.
 */
export function readConfig(saved: unknown): ReadConfig {
	const unread: string[] = [];
	const isRecord = typeof saved === "object" && saved !== null && !Array.isArray(saved);
	if (!isRecord) {
		return { config: createBaseConfig(), unread: ["The saved configuration is not one."] };
	}
	const draft = structuredClone(saved);
	for (;;) {
		const read = Config(draft);
		if (!(read instanceof type.errors)) return { config: read, unread };
		const [fault] = read;
		unread.push(fault.message);
		takeOut(draft, [...fault.path]);
	}
}
