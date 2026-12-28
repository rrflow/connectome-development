/** A configuration as one window sends it to the others. */
export interface SharedConfig<T> {
	/** The window that made the change. */
	from: string;
	config: T;
}

export interface WindowSync<T> {
	/** Sends what is configured now to the other windows. */
	announce(): void;
	/** Takes what a window sent; one's own message is not taken. */
	receive(message: SharedConfig<T>): void;
	/** Whether a change in the store is another window's, and so is neither saved nor sent again. */
	readonly receiving: boolean;
}

/**
 * Keeps the windows of one Connectome on the same configuration.
 *
 * Changes made while a message is on its way are sent in one message after it,
 * as they are by then. A message that cannot be sent is reported and stops
 * nothing: the next change is sent as usual, and saving does not depend on it.
 */
export function createWindowSync<T>(options: {
	window: string;
	read: () => T;
	apply: (config: T) => void;
	send: (message: SharedConfig<T>) => Promise<void>;
	onError: (error: unknown) => void;
}): WindowSync<T> {
	const { window, read, apply, send, onError } = options;
	let sending = false;
	let changed = false;
	let receiving = false;

	const deliver = async () => {
		sending = true;
		while (changed) {
			changed = false;
			try {
				await send({ from: window, config: read() });
			} catch (error) {
				onError(error);
			}
		}
		sending = false;
	};

	return {
		announce() {
			changed = true;
			if (!sending) void deliver();
		},
		receive({ from, config }) {
			if (from === window) return;
			receiving = true;
			try {
				apply(config);
			} finally {
				receiving = false;
			}
		},
		get receiving() {
			return receiving;
		},
	};
}
