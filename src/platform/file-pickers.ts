import type { FileFilter } from "~/adapter/base";
import { type SaveContent, type SaveContentProvider, writeSelectedFile } from "./selected-file";

const accepted = (filters?: FileFilter[]): FilePickerAcceptType[] | undefined =>
	filters?.map(({ name, extensions }) => ({
		description: name,
		accept: { "text/plain": extensions.map((extension) => `.${extension}` as const) },
	}));

/** A file made in this window, for a browser that can only download it. */
export async function fileOf(content: Blob | string | Response, name: string): Promise<File> {
	const body = content instanceof Response ? await content.blob() : content;
	return new File([body], name, { type: body instanceof Blob ? body.type : "text/plain" });
}

/**
 * Asks where to save and writes there. False when this browser has no such
 * window, so the caller can offer a download instead.
 */
export async function saveToPickedFile(
	content: SaveContent | SaveContentProvider,
	suggestedName?: string,
	filters?: FileFilter[],
): Promise<boolean> {
	if (!("showSaveFilePicker" in window)) return false;
	const picked = await window.showSaveFilePicker({
		suggestedName,
		startIn: "downloads",
		types: accepted(filters),
	});
	await writeSelectedFile(await picked.createWritable(), content);
	return true;
}

/** Asks for files to read. False when this browser has no such window. */
export async function pickFiles(filters?: FileFilter[], multiple = false): Promise<File[] | false> {
	if (!("showOpenFilePicker" in window)) return false;
	const picked = await window.showOpenFilePicker({
		multiple,
		startIn: "downloads",
		types: accepted(filters),
	});
	return Promise.all(picked.map((file) => file.getFile()));
}
