import { type } from "arktype";
import {
	DatasetTemplate,
	type WorkbenchDatasetTemplate,
} from "../../../../shell/config/model/workbench.ts";

/** The steps a template's checklist holds. */
const MOST_STEPS = 5;

/**
 * A file of templates. Unlike one that was saved here, a template from a file
 * has to be whole. What it says besides is a person's own, and is kept.
 */
const TemplateFile = type({
	version: "1",
	exportedAtUnixMs: "number",
	templates: DatasetTemplate.and({
		name: "string > 0",
		description: "string",
		schema: "string",
		skills: "string[]",
		researchReferences: "string[]",
		minimumRequirements: "string[]",
		filePatterns: "string[]",
		folderPatterns: "string[]",
		createdAtUnixMs: "number",
		updatedAtUnixMs: "number",
		steps: type("unknown[]").atMostLength(MOST_STEPS),
		learningEvents: type({
			requiresOperatorSignoff: "boolean",
			triggers: "unknown[]",
			actions: "unknown[]",
		}).array(),
	})
		.array()
		.atLeastLength(1),
});

export function buildTemplateExport(templates: WorkbenchDatasetTemplate[], now: number) {
	return { version: 1 as const, exportedAtUnixMs: now, templates };
}

export function parseTemplateImport(
	input: unknown,
	newId: () => string,
): WorkbenchDatasetTemplate[] {
	const file = TemplateFile(input);
	if (file instanceof type.errors) {
		throw new Error(`Invalid or unsupported template export: ${file[0].message}`);
	}
	return structuredClone(file.templates).map((entry) => ({
		...entry,
		id: newId(),
		steps: entry.steps.map((item) => ({ ...item, id: newId() })),
		learningEvents: entry.learningEvents.map((item) => ({
			...item,
			id: newId(),
			triggers: item.triggers.map((value) => ({ ...value, id: newId() })),
			actions: item.actions.map((value) => ({ ...value, id: newId() })),
		})),
	}));
}
