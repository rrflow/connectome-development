import { ensureSyntaxTree } from "@codemirror/language";
import { EditorState, type Extension } from "@codemirror/state";
import { type Highlighter, highlightTree } from "@lezer/highlight";

/** The colours of the block around the code. */
export interface BlockColors {
	background: string;
	text: string;
}

const ESCAPES: Record<string, string> = {
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	'"': "&quot;",
	"'": "&#39;",
};

/** `text` with the characters HTML gives meaning escaped. */
export function escapeHtml(text: string): string {
	return text.replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

/** How long a parse may take before the rest is copied uncoloured. */
const PARSE_TIMEOUT_MS = 500;

/**
 * `code` as a self-contained `<pre>` whose spans carry their colour inline,
 * so it pastes coloured into a document, slide or mail. `language` is any
 * CodeMirror language extension; `highlighter` names each span by its colour,
 * as `createStyleHighlighter` in `./theme.tsx` does. Text the language does
 * not colour takes the block's text colour.
 */
export function highlightHtml(
	code: string,
	language: Extension,
	highlighter: Highlighter,
	colors: BlockColors,
): string {
	const state = EditorState.create({ doc: code, extensions: [language] });
	const tree = ensureSyntaxTree(state, code.length, PARSE_TIMEOUT_MS);
	const parts: string[] = [];
	let at = 0;
	if (tree) {
		highlightTree(tree, highlighter, (from, to, color) => {
			if (from > at) parts.push(escapeHtml(code.slice(at, from)));
			parts.push(
				`<span style="color:${color.split(" ").pop()}">${escapeHtml(code.slice(from, to))}</span>`,
			);
			at = to;
		});
	}
	if (at < code.length) parts.push(escapeHtml(code.slice(at)));
	const style = [
		`background:${colors.background}`,
		`color:${colors.text}`,
		"font-family:'JetBrains Mono',monospace",
		"font-size:13px",
		"line-height:1.5",
		"padding:12px 16px",
		"border-radius:8px",
		"white-space:pre",
		"overflow:auto",
	].join(";");
	return `<pre style="${style}"><code>${parts.join("")}</code></pre>`;
}
