import { FileFilter } from "~/adapter/base";
import {
	type SaveContent,
	type SaveContentProvider,
	writeSelectedFile,
} from "./write-selected-file";

export type { SaveContent, SaveContentProvider } from "./write-selected-file";

function mapFileFilter(filters: FileFilter[]): FilePickerAcceptType[] {
	return filters.map((f) => ({
		description: f.name,
		accept: {
			"text/plain": f.extensions.map((e) => `.${e}`) as any,
		},
	}));
}

export async function createFileDefinition(
	input: Blob | string | Response,
	name: string,
): Promise<Blob> {
	const content = input instanceof Response ? await input.blob() : input;

	return new File([content], name, {
		type: content instanceof Blob ? content.type : "text/plain",
	});
}

export async function openAndWriteFile(
	content: SaveContent | SaveContentProvider,
	name?: string,
	filters?: FileFilter[],
): Promise<boolean> {
	if (!("showSaveFilePicker" in window)) {
		return false;
	}

	const fileHandle = await window.showSaveFilePicker({
		suggestedName: name,
		startIn: "downloads",
		types: filters ? mapFileFilter(filters) : undefined,
	});

	const writableStream = await fileHandle.createWritable();
	await writeSelectedFile(writableStream, content);

	return true;
}

export async function openAndReadFiles(
	filters?: FileFilter[],
	multiple?: boolean,
): Promise<File[] | false> {
	if (!("showOpenFilePicker" in window)) {
		return false;
	}

	const fileHandles = await window.showOpenFilePicker({
		multiple: multiple ?? false,
		startIn: "downloads",
		types: filters ? mapFileFilter(filters) : undefined,
	});

	return Promise.all(fileHandles.map((fileHandle) => fileHandle.getFile()));
}
