import { Group, Stack, Text } from "@mantine/core";
import { hideNotification, showNotification } from "@mantine/notifications";
import {
	DateArg,
	DurationUnit,
	formatRelative,
	startOfDay,
	startOfHour,
	startOfMinute,
} from "date-fns";
import escapeRegex from "escape-string-regexp";
import { shake, uid } from "radash";
import type { CSSProperties, FocusEvent, ReactNode, SyntheticEvent } from "react";
import { adapter } from "~/adapter";
import { Spacer } from "~/components/Spacer";
import type { Protocol, Selectable } from "~/shared/types";
import { openErrorModal } from "../platform/errors";

export const Y_SLIDE_TRANSITION = {
	in: { opacity: 1, transform: "translateY(0)" },
	out: { opacity: 0, transform: "translateY(-20px)" },
	common: { transformOrigin: "top" },
	transitionProperty: "transform, opacity",
};

export const ON_STOP_PROPAGATION = (e: SyntheticEvent<any>) => {
	e.stopPropagation();
};

export const ON_FOCUS_SELECT = (e: FocusEvent<HTMLElement>) => {
	if (e.target instanceof HTMLInputElement) {
		e.target.select();
	} else {
		const text = e.target.childNodes[0] as Text;
		const range = document.createRange();

		range.selectNode(text);
		window.getSelection()?.removeAllRanges();
		window.getSelection()?.addRange(range);
	}
};

/**
 * Display an error notification
 *
 * @param title The title message
 * @param subtitle The subtitle message
 */
export function showErrorNotification(info: {
	title: ReactNode;
	content: any;
	additionalInfo?: { title: string; content: string }[];
}) {
	if (info.content instanceof Error) {
		showNotification({
			color: "red",
			autoClose: false,
			message: (
				<Group
					style={{
						cursor: "pointer",
					}}
					onClick={() => {
						openErrorModal(
							info.title,
							info.content.message,
							info.content.cause,
							info.content.stack,
							info.additionalInfo,
						);
					}}
				>
					<Stack gap={0}>
						<Text
							fw={600}
							c="bright"
						>
							{info.title}
						</Text>
						<Text>Click here for more details</Text>
					</Stack>
					<Spacer />
				</Group>
			),
			onClick: (e) => {
				hideNotification(e.currentTarget.id);
			},
		});
	} else {
		showNotification({
			color: "red",
			title: info.title,
			message: info.content,
		});
	}
}

/**
 * Display a warning notification
 *
 * @param title The title message
 * @param subtitle The subtitle message
 */
export function showWarning(info: {
	title: ReactNode;
	subtitle: ReactNode;
	autoClose?: boolean | number;
}) {
	showNotification({
		color: "orange",
		autoClose: info.autoClose,
		message: (
			<Stack gap={0}>
				<Text
					fw={600}
					c="bright"
				>
					{info.title}
				</Text>
				<Text>{info.subtitle}</Text>
			</Stack>
		),
	});
}

/**
 * Display an informative notification
 *
 * @param title The title message
 * @param subtitle The subtitle message
 */
export function showInfo(info: { title: ReactNode; subtitle: ReactNode }) {
	showNotification({
		color: "violet.6",
		message: (
			<Stack gap={0}>
				<Text
					fw={600}
					c="bright"
				>
					{info.title}
				</Text>
				<Text>{info.subtitle}</Text>
			</Stack>
		),
	});
}

/**
 * Returns the mod of the given numbers, even if the result is negative
 *
 * @param n The number to mod
 * @param m The mod
 */
export function mod(n: number, m: number) {
	return ((n % m) + m) % m;
}

/**
 * Create a new unique id
 */
export function newId() {
	return uid(9);
}

/**
 * Wrap a promise in a timeout
 *
 * @param cb The callback providing the promise
 * @param timeout The timeout in milliseconds
 * @returns The promise
 */
export function timeout<T>(cb: () => Promise<T>, timeout = 1000) {
	return new Promise<T>((res, rej) => setTimeout(() => cb().then(res).catch(rej), timeout));
}

/**
 * Clamp a value between a min and max
 *
 * @param value The value to clamp
 * @param min The minimum value
 * @param max The maximum value
 * @returns The clamped value
 */
export function clamp(value: number, min: number, max: number) {
	return Math.min(Math.max(value, min), max);
}

/**
 * Compute a unique name based on the given name and existing names
 *
 * @param baseName The base name
 * @param existing The list of existing names
 * @returns
 */
export function uniqueName(baseName: string, existing: string[]) {
	let tempName = "";
	let counter = 0;

	do {
		tempName = `${baseName} ${counter ? counter + 1 : ""}`.trim();
		counter++;
	} while (existing.includes(tempName));

	return tempName;
}

/**
 * A simplistic fuzzy match function which matches
 * the query against the target string
 *
 * @param query The query to match
 * @param target The target string
 * @returns Result
 */
export function fuzzyMatch(query: string, target: string) {
	const pattern = query
		.split(" ")
		.map((q) => escapeRegex(q))
		.join(".*?");
	const regex = new RegExp(pattern, "i");

	return regex.test(target);
}

/**
 * A simplistic fuzzy match function which matches
 * the query against the target string. Allows passing
 * multiple queries separated by commas.
 *
 * @param query The query to match
 * @param target The target string
 * @returns Result
 */
export function fuzzyMultiMatch(query: string, target: string) {
	return query
		.split(",")
		.filter((q) => q.trim().length > 0)
		.some((q) => fuzzyMatch(q, target));
}

/**
 * Check if the current platform is mobile
 */
export function isMobile() {
	const userAgent = navigator.userAgent.toLowerCase();
	return /android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini/.test(userAgent);
}

/**
 * Returns whether the given event considers the mod key to be pressed
 *
 * @param event The event to check
 * @returns True if the mod key is pressed
 * @deprecated
 */
export function isModKey(event: Event) {
	if (event instanceof KeyboardEvent)
		return adapter.platform === "darwin" ? event.key === "Meta" : event.key === "Control";

	if (event instanceof MouseEvent)
		return adapter.platform === "darwin" ? event.metaKey : event.ctrlKey;

	return false;
}

/**
 * Slugify the given string for use in URLs and file names
 *
 * @param text The text to slugify
 * @returns The slugified text
 */
export function slugify(text: string) {
	return text
		.normalize("NFD")
		.replaceAll(/[\u0300-\u036F]/g, "")
		.toLowerCase()
		.replaceAll(/\s+/g, "-")
		.replaceAll(/[^\da-z-]/g, "")
		.replaceAll(/-+/g, "-")
		.replaceAll(/^-+|-+$/g, "");
}

/**
 * Allow spreading optional values into an array
 *
 * @param value The optional value
 * @returns Array with the value or empty array
 */
export function optional<T>(value: T | T[] | false | undefined | null): T[] {
	return value ? (Array.isArray(value) ? value : [value]) : [];
}

/**
 * Returns true when the two strings are similar, being case, whitespace, and diacritic insensitive
 */
export function isSimilar(a: string, b: string) {
	const left = a.normalize("NFD").replace(/[\u0300-\u036f\s]/g, "");
	const right = b.normalize("NFD").replace(/[\u0300-\u036f\s]/g, "");

	return left.toLowerCase() === right.toLowerCase();
}

/**
 * Pluralize the given word based on the count
 */
export function plural(count: number, singular: string, plural = `${singular}s`) {
	return count === 1 ? singular : plural;
}

/**
 * Compile a static list of strings into a selectable list
 */
export function selectable(values: string[]): Selectable[] {
	return values.map((value) => ({ value, label: value }));
}
