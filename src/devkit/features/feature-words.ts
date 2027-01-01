/** A feature's key as a person reads it: `Project branches`. */
export function featureName(key: string): string {
	const words = key.replaceAll("-", " ");
	return words.charAt(0).toUpperCase() + words.slice(1);
}

/** How far along a feature is, in a word and a sentence. */
export function phaseText(phase: string): { label: string; meaning: string } {
	switch (phase) {
		case "experimental":
			return { label: "Experimental", meaning: "Still being built. It may change or go." };
		case "preview":
			return { label: "Preview", meaning: "Works, and is being tried before it is kept." };
		default:
			return { label: "General", meaning: "Finished. On for everyone unless turned off." };
	}
}
