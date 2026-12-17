import type { Settings } from "sigma/settings";
import type { NodeDisplayData, PartialButFor } from "sigma/types";
import { getIsLight } from "~/shared/ui/theme/useColorScheme";

/** Display data sigma passes to label and hover renderers for any graph. */
type LabelData = PartialButFor<NodeDisplayData, "x" | "y" | "size" | "label" | "color">;
/** The renderers read only display settings, so they serve every graph type. */
type AnySettings = Settings<any, any, any>;

export function drawHover(
	context: CanvasRenderingContext2D,
	data: LabelData,
	settings: AnySettings,
): void {
	const size = data.labelSize || settings.labelSize;
	const font = settings.labelFont;
	const weight = settings.labelWeight;
	const isLight = getIsLight();

	const display = { ...data, label: data.label || data.hoverLabel };

	context.font = `${weight} ${size}px ${font}`;
	context.fillStyle = isLight ? "#FFF" : "#000";

	const PADDING = 4;

	if (typeof display.label === "string") {
		const textWidth = context.measureText(display.label).width;
		const boxWidth = Math.round(textWidth + 5);
		const boxHeight = Math.round(size + 2 * PADDING);
		const radius = Math.max(display.size, size / 2) + PADDING;

		const angleRadian = Math.asin(boxHeight / 2 / radius);
		const xDeltaCoord = Math.sqrt(Math.abs(radius ** 2 - (boxHeight / 2) ** 2));

		context.beginPath();
		context.moveTo(display.x + xDeltaCoord, display.y + boxHeight / 2);
		context.lineTo(display.x + radius + boxWidth, display.y + boxHeight / 2);
		context.lineTo(display.x + radius + boxWidth, display.y - boxHeight / 2);
		context.lineTo(display.x + xDeltaCoord, display.y - boxHeight / 2);
		context.arc(display.x, display.y, radius, angleRadian, -angleRadian);
		context.closePath();
		context.fill();
	} else {
		context.beginPath();
		context.arc(display.x, display.y, display.size + PADDING, 0, Math.PI * 2);
		context.closePath();
		context.fill();
	}

	// And finally we draw the label
	drawLabel(context, display, settings);
}

export function drawLabel(
	context: CanvasRenderingContext2D,
	data: LabelData,
	settings: AnySettings,
): void {
	if (!data.label) return;

	const size = data.labelSize || settings.labelSize;
	const font = settings.labelFont;
	const weight = settings.labelWeight;
	const color = data.labelColor || settings.labelColor.color;

	context.fillStyle = color;
	context.font = `${weight} ${size}px ${font}`;

	context.fillText(data.label, data.x + data.size + 3, data.y + size / 3);
}

/** Padding inside a node card, in pixels. */
export const CARD_PADDING = 6;
/** Height of one line of a node card, past the label size. */
export const CARD_LEADING = 4;

/** The card's text lines: the node's name, then its entries. */
export function cardText(label: string, lines: readonly string[]): string[] {
	return [label, ...lines];
}

/** Width and height a node card takes, measured with the label font. */
export function measureCard(
	context: CanvasRenderingContext2D,
	text: readonly string[],
	size: number,
	settings: AnySettings,
): { width: number; height: number } {
	let widest = 0;
	text.forEach((line, i) => {
		context.font = `${i === 0 ? "600" : "400"} ${size}px ${settings.labelFont}`;
		widest = Math.max(widest, context.measureText(line).width);
	});
	return {
		width: Math.ceil(widest + 2 * CARD_PADDING),
		height: text.length * (size + CARD_LEADING) + 2 * CARD_PADDING - CARD_LEADING,
	};
}

/**
 * A node card with its top-left corner at (`left`, `top`): a filled box, a
 * solid or dashed border, the name in bold and one entry per line under it.
 */
export function drawCard(
	context: CanvasRenderingContext2D,
	box: { left: number; top: number; width: number; height: number },
	text: readonly string[],
	options: { size: number; dashed: boolean; highlighted: boolean; color: string },
	settings: AnySettings,
): void {
	const isLight = getIsLight();
	context.save();
	context.globalAlpha = 0.92;
	context.fillStyle = isLight ? "#FFF" : "#111";
	context.beginPath();
	context.roundRect(box.left, box.top, box.width, box.height, 4);
	context.fill();
	context.globalAlpha = 1;
	context.strokeStyle = options.color;
	context.lineWidth = options.highlighted ? 2 : 1;
	context.setLineDash(options.dashed ? [4, 3] : []);
	context.stroke();
	context.setLineDash([]);
	context.fillStyle = options.color;
	text.forEach((line, i) => {
		context.font = `${i === 0 ? "600" : "400"} ${options.size}px ${settings.labelFont}`;
		const baseline =
			box.top + CARD_PADDING + i * (options.size + CARD_LEADING) + options.size * 0.8;
		context.fillText(line, box.left + CARD_PADDING, baseline);
	});
	context.restore();
}
