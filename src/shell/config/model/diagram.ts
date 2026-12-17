/*
 * How the schema diagram is drawn. The settings hold the defaults; a project
 * keeps only the choices it has made itself.
 */
import { type } from "arktype";

export const Diagram = type({
	/** Spaced by links, or layered along them; `Arrangement` in `shared/ui/graph/live-layout.ts`. */
	layout: "'spaced' | 'right' | 'left' | 'down'",
	/** A table's name, its name and counts, or a card of its fields. */
	nodeContent: "'name' | 'summary' | 'fields'",
	lineStyle: "'curved' | 'straight'",
	/** Relations and event subjects, or relations only. */
	linkMode: "'all' | 'relations'",
	/** What hovering a table lights; `HoverFocus` in `shared/ui/graph/focus.ts`. */
	hoverFocus: "'none' | 'neighbours' | 'chain' | 'recursive'",
}).onUndeclaredKey("delete");

export type DiagramOptions = typeof Diagram.infer;
export type DiagramChoices = Partial<DiagramOptions>;
