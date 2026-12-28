import type { DiagramChoices, DiagramOptions } from "../../../config/model/diagram.ts";

export type { DiagramChoices, DiagramOptions };

/**
 * How a project draws its schema diagram. Settings hold the app's defaults; a
 * project keeps its own choice for any of them, made on the diagram, and a
 * choice it has not made follows the default. Pure, so
 * `scripts/test-diagram-choices.mjs` checks it without a window.
 */
export const DIAGRAM_OPTION_KEYS: readonly (keyof DiagramOptions)[] = [
	"layout",
	"nodeContent",
	"lineStyle",
	"linkMode",
	"hoverFocus",
];

/** The options a project draws with: its own choices over the app's defaults. */
export function resolveDiagram(defaults: DiagramOptions, project?: DiagramChoices): DiagramOptions {
	const resolved = { ...defaults };
	for (const key of DIAGRAM_OPTION_KEYS) {
		const choice = project?.[key];
		if (choice !== undefined) Object.assign(resolved, { [key]: choice });
	}
	return resolved;
}

/** A project's choices with one more made; choosing the default forgets the choice. */
export function chooseDiagram<K extends keyof DiagramOptions>(
	defaults: DiagramOptions,
	project: DiagramChoices | undefined,
	key: K,
	value: DiagramOptions[K],
): DiagramChoices {
	const next: DiagramChoices = { ...project };
	if (defaults[key] === value) delete next[key];
	else next[key] = value;
	return next;
}

/** Whether a project has made any choice of its own. */
export const hasOwnChoices = (project?: DiagramChoices) =>
	DIAGRAM_OPTION_KEYS.some((key) => project?.[key] !== undefined);
