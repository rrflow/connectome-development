import { showError, showInfo } from "./notify";

/** Puts text on the clipboard and says what was copied, or that it was not. */
export async function copyText(text: string, what: string, which: string) {
	try {
		await navigator.clipboard.writeText(text);
		showInfo({ title: `${what} copied`, subtitle: which });
	} catch (error) {
		const content = error instanceof Error ? error : new Error(String(error));
		showError({ title: `${what} could not be copied`, content });
	}
}
