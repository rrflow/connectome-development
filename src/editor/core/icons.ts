import { iconFunction, iconTable, iconVariable } from "~/shared/assets/icons";

/** The kinds of completion that have a picture, by CodeMirror's name for each. */
const PICTURES = {
	variable: { path: iconVariable, color: "#ffde00" },
	function: { path: iconFunction, color: "#ff9b67" },
	class: { path: iconTable, color: "#EC7F3A" },
};

/** Gives the styles the pictures of completions, as `--connectome-editor-icon-<kind>`. */
export function defineCompletionIcons() {
	for (const [kind, { path, color }] of Object.entries(PICTURES)) {
		const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="${path}" fill="${color}" stroke="${color}" stroke-width="0.75"/></svg>`;
		document.documentElement.style.setProperty(
			`--connectome-editor-icon-${kind}`,
			`url("data:image/svg+xml;base64,${btoa(svg)}")`,
		);
	}
}
