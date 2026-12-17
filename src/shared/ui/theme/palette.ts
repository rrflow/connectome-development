import type { MantineColorsTuple } from "@mantine/core";

/** Near-black teal-tinted neutrals, the surface of the dark scheme. */
const obsidian: MantineColorsTuple = [
	"#F3F7F7",
	"#E3EBEC",
	"#D3DEDF",
	"#9BB0B3",
	"#7D9599",
	"#4E666B",
	"#2F464B",
	"#16292E",
	"#0E1E22",
	"#081417",
];

/**
 * What Mantine paints its own surfaces with in the dark scheme: table stripes,
 * switches, disabled buttons. From light text to the page, in the same tint.
 */
const dark: MantineColorsTuple = [
	"#D3DEDF",
	"#B8C7C9",
	"#7D9599",
	"#5F777B",
	"#2F464B",
	"#23383D",
	"#16292E",
	"#0E1E22",
	"#0B181B",
	"#081417",
];

/** Cool blue-tinted neutrals for secondary surfaces and text. */
const slate: MantineColorsTuple = [
	"#F5F6F7",
	"#E7E9ED",
	"#DCDFE4",
	"#9AA1AB",
	"#848B95",
	"#6F7988",
	"#393F48",
	"#1D2229",
	"#14191F",
	"#0C0F14",
];

/** Connectome's accent: a burnt orange scale, the "to" end of the gradient. */
const rrflow: MantineColorsTuple = [
	"#FFF1E8",
	"#FFDCC4",
	"#FFBE94",
	"#F79C62",
	"#EC7F3A",
	"#CC5500",
	"#B84D00",
	"#8F3B00",
	"#6B2C00",
	"#4A1F00",
];

/**
 * Every scale a component may name. `violet` is the name components ask for an
 * accent by; both follow the look chosen in Settings (`accent.scss`).
 */
export const PALETTE = { obsidian, dark, slate, rrflow, violet: rrflow };

/** The accent, from its bright end to its deep one. */
export const ACCENT_GRADIENT = {
	from: "var(--connectome-gradient-from)",
	to: "var(--connectome-gradient-to)",
	deg: 135,
};
