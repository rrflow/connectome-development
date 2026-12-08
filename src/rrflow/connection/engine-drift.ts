/*
 * How a connected engine differs from the one this Connectome was built
 * against. Connectome's views, value rules and goldens are pinned to one
 * engine revision; an engine of another version, or one that offers its
 * capabilities differently, may refuse or answer what those views expect
 * otherwise. The engine's handshake reports its version and capabilities but
 * not its source revision, so two builds of one version compare equal here.
 */

export interface OfferedCapability {
	name: string;
	status: string;
}

export interface EngineOffer {
	version: string;
	capabilities: readonly OfferedCapability[];
}

/** Each way the connected engine differs from the pinned one, as a sentence; none when they agree. */
export function engineDrift(connected: EngineOffer, pinned: EngineOffer): string[] {
	const differences: string[] = [];
	if (connected.version !== pinned.version) {
		differences.push(
			`The engine reports version ${connected.version}; this Connectome was built against ${pinned.version}.`,
		);
	}
	const offered = new Map(connected.capabilities.map((item) => [item.name, item.status]));
	const expected = new Map(pinned.capabilities.map((item) => [item.name, item.status]));
	for (const [name, status] of expected) {
		const now = offered.get(name);
		if (now === undefined) {
			differences.push(`The engine does not offer ${name}, which this Connectome expects.`);
		} else if (now !== status) {
			differences.push(
				`The engine offers ${name} as ${now}; this Connectome expects ${status}.`,
			);
		}
	}
	for (const name of offered.keys()) {
		if (!expected.has(name)) {
			differences.push(`The engine offers ${name}, which this Connectome does not know.`);
		}
	}
	return differences;
}
