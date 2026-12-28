/**
 * A picture of a whole graph, not just the part on screen: every node where
 * the layout put it, every edge, the labels and the legend, as one SVG. The
 * PNG is the same SVG drawn onto a canvas. Nothing here reads the screen, so
 * the picture is the same at any zoom and in any window size.
 */

export interface SnapshotNode {
	id: string;
	label: string;
	x: number;
	y: number;
	/** Radius in pixels, as the canvas draws it. */
	size: number;
	color: string;
}

export interface SnapshotEdge {
	from: string;
	to: string;
}

export interface SnapshotLegendRow {
	label: string;
	color: string;
	count: number;
}

export interface SnapshotInput {
	nodes: readonly SnapshotNode[];
	edges: readonly SnapshotEdge[];
	directed: boolean;
	curved: boolean;
	title: string;
	legend: readonly SnapshotLegendRow[];
	colors: { background: string; edge: string; label: string; muted: string };
	font: string;
}

export interface Snapshot {
	svg: string;
	width: number;
	height: number;
	/** Nodes whose label is drawn; the rest are unlabelled to keep the picture readable. */
	labelled: number;
}

/** Room around the drawing, in pixels. */
export const SNAPSHOT_PADDING = 24;
/** Labels drawn at most: the most linked nodes first. Every node is still drawn. */
export const MAX_SNAPSHOT_LABELS = 150;
const LABEL_SIZE = 12;
const LABEL_GAP = 4;
const LEGEND_ROW = 18;
const TITLE_SIZE = 14;
/** Width a label may run to past its node, as a rough count of characters. */
const LABEL_RUN = 7;
/** Bend of a curved edge as a share of its length; sigma's curve program bends about this much. */
const CURVATURE = 0.25;
/** Pixels per layout unit chosen so the drawing's longer side spans this much. */
const DRAWING_SPAN = (count: number) => Math.min(4000, Math.max(800, Math.sqrt(count) * 120));

/** Text safe inside an SVG element or attribute. */
export function escapeXml(text: string): string {
	return text
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&apos;");
}

const fixed = (value: number) => Number(value.toFixed(2));

/** The whole graph as one SVG document, sized to fit every node, label and the legend. */
export function graphSvg(input: SnapshotInput): Snapshot {
	const { nodes, edges, colors } = input;
	const header = TITLE_SIZE + LABEL_GAP * 2 + input.legend.length * LEGEND_ROW + LABEL_GAP;
	const largest = nodes.reduce((max, node) => Math.max(max, node.size), 0);
	// A reduce, not Math.min(...xs): spreading a very large graph overflows the stack.
	const bound = (
		pick: (node: SnapshotNode) => number,
		better: (a: number, b: number) => number,
	) =>
		nodes.length === 0
			? 0
			: nodes.reduce((best, node) => better(best, pick(node)), pick(nodes[0]));
	const minX = bound((node) => node.x, Math.min);
	const maxX = bound((node) => node.x, Math.max);
	const minY = bound((node) => node.y, Math.min);
	const maxY = bound((node) => node.y, Math.max);
	const spanX = maxX - minX;
	const spanY = maxY - minY;
	const span = DRAWING_SPAN(nodes.length);
	const scale = Math.max(spanX, spanY) > 0 ? span / Math.max(spanX, spanY) : 1;
	const longest = nodes.reduce((max, node) => Math.max(max, node.label.length), 0);
	const labelRoom = Math.min(longest, 40) * LABEL_RUN + LABEL_GAP;
	const margin = SNAPSHOT_PADDING + largest;
	const width = Math.ceil(Math.max(spanX * scale + margin * 2 + labelRoom, 320));
	const height = Math.ceil(spanY * scale + margin * 2 + header);

	// Graph y grows upward, as the canvas draws it; SVG y grows downward.
	const place = new Map(
		nodes.map((node) => [
			node.id,
			{
				x: fixed(margin + (node.x - minX) * scale),
				y: fixed(header + margin + (maxY - node.y) * scale),
			},
		]),
	);

	const radius = new Map(nodes.map((node) => [node.id, node.size]));
	const lines: string[] = [];
	for (const edge of edges) {
		const from = place.get(edge.from);
		const to = place.get(edge.to);
		if (!from || !to) continue;
		const marker = input.directed ? ' marker-end="url(#arrow)"' : "";
		if (from.x === to.x && from.y === to.y) {
			const loop = Math.max(largest, 8);
			lines.push(
				`<path d="M${from.x} ${from.y} c ${loop} ${-loop * 2} ${loop * 2} 0 0 0" fill="none"${marker}/>`,
			);
		} else if (input.curved) {
			const mx = (from.x + to.x) / 2;
			const my = (from.y + to.y) / 2;
			const cx = fixed(mx - (to.y - from.y) * CURVATURE);
			const cy = fixed(my + (to.x - from.x) * CURVATURE);
			lines.push(
				`<path d="M${from.x} ${from.y} Q${cx} ${cy} ${to.x} ${to.y}" fill="none"${marker}/>`,
			);
		} else {
			// An arrow ends at the target's rim, not under it.
			const length = Math.hypot(to.x - from.x, to.y - from.y);
			const back = input.directed ? Math.min(radius.get(edge.to) ?? 0, length / 2) : 0;
			const x2 = fixed(to.x - ((to.x - from.x) / length) * back);
			const y2 = fixed(to.y - ((to.y - from.y) / length) * back);
			lines.push(`<line x1="${from.x}" y1="${from.y}" x2="${x2}" y2="${y2}"${marker}/>`);
		}
	}

	// The most linked nodes carry labels, as on the canvas.
	const ranked = [...nodes].sort((a, b) => b.size - a.size || a.id.localeCompare(b.id));
	const labelledIds = new Set(ranked.slice(0, MAX_SNAPSHOT_LABELS).map((node) => node.id));
	const circles: string[] = [];
	const labels: string[] = [];
	for (const node of nodes) {
		const at = place.get(node.id);
		if (!at) continue;
		circles.push(
			`<circle cx="${at.x}" cy="${at.y}" r="${fixed(node.size)}" fill="${escapeXml(node.color)}"><title>${escapeXml(node.label)}</title></circle>`,
		);
		if (labelledIds.has(node.id) && node.label) {
			labels.push(
				`<text x="${fixed(at.x + node.size + LABEL_GAP)}" y="${fixed(at.y + LABEL_SIZE / 3)}">${escapeXml(node.label)}</text>`,
			);
		}
	}

	const legend = input.legend.map((row, index) => {
		const y = TITLE_SIZE + LABEL_GAP * 2 + index * LEGEND_ROW + LEGEND_ROW / 2;
		return `<circle cx="${SNAPSHOT_PADDING + 5}" cy="${y}" r="5" fill="${escapeXml(row.color)}"/><text x="${SNAPSHOT_PADDING + 16}" y="${y + 4}">${escapeXml(row.label)} (${row.count})</text>`;
	});

	const font = escapeXml(input.font);
	const svg = [
		`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
		`<defs><marker id="arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="${escapeXml(colors.edge)}"/></marker></defs>`,
		`<rect width="100%" height="100%" fill="${escapeXml(colors.background)}"/>`,
		`<text x="${SNAPSHOT_PADDING}" y="${TITLE_SIZE + LABEL_GAP}" font-family="${font}" font-size="${TITLE_SIZE}" font-weight="600" fill="${escapeXml(colors.label)}">${escapeXml(input.title)}</text>`,
		`<g font-family="${font}" font-size="${LABEL_SIZE}" fill="${escapeXml(colors.muted)}">${legend.join("")}</g>`,
		`<g stroke="${escapeXml(colors.edge)}" stroke-width="1">${lines.join("")}</g>`,
		`<g>${circles.join("")}</g>`,
		`<g font-family="${font}" font-size="${LABEL_SIZE}" font-weight="500" fill="${escapeXml(colors.label)}">${labels.join("")}</g>`,
		"</svg>",
	].join("\n");

	return { svg, width, height, labelled: labels.length };
}

/** Draws the SVG onto a canvas at `pixelRatio` and returns it as a PNG. Browser only. */
export async function svgToPng(snapshot: Snapshot, pixelRatio = 2): Promise<Blob> {
	const url = URL.createObjectURL(new Blob([snapshot.svg], { type: "image/svg+xml" }));
	try {
		const image = new Image();
		image.decoding = "async";
		image.src = url;
		await image.decode();
		const canvas = document.createElement("canvas");
		// Browsers refuse canvases past about 16k pixels a side; the ratio drops to fit.
		const ratio = Math.min(pixelRatio, 16000 / Math.max(snapshot.width, snapshot.height));
		canvas.width = Math.round(snapshot.width * ratio);
		canvas.height = Math.round(snapshot.height * ratio);
		const context = canvas.getContext("2d");
		if (!context) throw new Error("This window cannot draw an image");
		context.scale(ratio, ratio);
		context.drawImage(image, 0, 0, snapshot.width, snapshot.height);
		return await new Promise<Blob>((resolve, reject) =>
			canvas.toBlob(
				(blob) =>
					blob ? resolve(blob) : reject(new Error("The image could not be encoded")),
				"image/png",
			),
		);
	} finally {
		URL.revokeObjectURL(url);
	}
}
