const ID_LENGTH = 9;
const ID_LETTERS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
/** The random bytes that name each letter equally often; a higher one is drawn again. */
const FAIR_BYTES = 256 - (256 % ID_LETTERS.length);

/** A new id for something this window keeps: a tab, a connection, a saved query. */
export function newId(): string {
	let id = "";
	while (id.length < ID_LENGTH) {
		for (const byte of crypto.getRandomValues(new Uint8Array(ID_LENGTH))) {
			if (byte < FAIR_BYTES && id.length < ID_LENGTH)
				id += ID_LETTERS[byte % ID_LETTERS.length];
		}
	}
	return id;
}

/** `value`, held between `least` and `most`. */
export function clamp(value: number, least: number, most: number): number {
	return Math.min(Math.max(value, least), most);
}

/** The items to spread into a list when a condition holds, and none when it does not. */
export function optional<T>(items: T | T[] | false | null | undefined): T[] {
	if (!items) return [];
	return Array.isArray(items) ? items : [items];
}
