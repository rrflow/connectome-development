import { type IDBPDatabase, openDB } from "idb";

const DATABASE = "Connectome";
const DATABASE_VERSION = 1;
const STORE = "store";
const CONFIG = "Connectome:config";

let opened: Promise<IDBPDatabase> | undefined;

/** Opened at the first read or write, so a desktop window never makes one. */
function database() {
	opened ??= openDB(DATABASE, DATABASE_VERSION, {
		upgrade: (created) => {
			created.createObjectStore(STORE);
		},
	});
	return opened;
}

/** The configuration this browser keeps, if it has kept one. */
export async function readBrowserConfig(): Promise<unknown> {
	return (await database()).get(STORE, CONFIG);
}

export async function writeBrowserConfig(config: unknown): Promise<void> {
	await (await database()).put(STORE, config, CONFIG);
}
