import { Alert, Badge, Group, NumberInput, SimpleGrid, Stack, Text } from "@mantine/core";
import { useMemo } from "react";
import { formatSize, shortDigest } from "~/shared/lib/format";
import { useLanguageExtension } from "~/shared/ui/code/useLanguageExtension";
import { CodeEditor } from "~/shared/ui/editor/CodeEditor";
import { Section } from "~/shared/ui/Section";
import {
	type FunctionDraft,
	type FunctionLimits,
	type FunctionShape,
	parseShape,
	type RrdFunction,
	RUNTIME_LABEL,
	shapeText,
} from "../services/drafts";

export interface FunctionEditorProps {
	draft: FunctionDraft;
	/** The stored function the draft was opened from; none for a new one. */
	stored: RrdFunction | undefined;
	/** The text of each shape as it is being typed. */
	shapes: { input: string; output: string };
	onShapes: (shapes: { input: string; output: string }) => void;
	onDraft: (draft: FunctionDraft) => void;
	/** The largest source the engine accepts, in bytes. */
	maxSourceBytes: number;
}

const LIMITS: { field: keyof FunctionLimits; label: string; hint: string }[] = [
	{ field: "max_input_bytes", label: "Input bytes", hint: "The largest input it accepts" },
	{ field: "max_output_bytes", label: "Output bytes", hint: "The largest output it may give" },
	{ field: "memory_bytes", label: "Memory bytes", hint: "What the sandbox may hold" },
	{ field: "stack_bytes", label: "Stack bytes", hint: "Smaller than memory" },
	{ field: "max_interrupts", label: "Interrupts", hint: "JavaScript's step budget" },
	{ field: "max_fuel", label: "Fuel", hint: "WebAssembly's step budget" },
];

/** One side's shape: the JSON a person edits, and what is wrong with it. */
function ShapeField(props: {
	label: string;
	text: string;
	testId: string;
	onText: (text: string, shape: FunctionShape | undefined) => void;
}) {
	const extensions = useLanguageExtension("json");
	const parsed = useMemo(() => parseShape(props.text), [props.text]);
	return (
		<Stack gap={4}>
			<Text
				fz="sm"
				fw={600}
			>
				{props.label}
			</Text>
			<CodeEditor
				value={props.text}
				extensions={extensions}
				mih={96}
				data-testid={props.testId}
				onChange={(text) => {
					const next = parseShape(text);
					props.onText(text, next.ok ? next.value : undefined);
				}}
			/>
			{!parsed.ok && (
				<Text
					fz="xs"
					c="red"
				>
					{parsed.error}
				</Text>
			)}
		</Stack>
	);
}

/**
 * The source, the two shapes and the limits of one function. A WebAssembly
 * function is shown and cannot be written here: its module is not text.
 */
export function FunctionEditor({
	draft,
	stored,
	shapes,
	onShapes,
	onDraft,
	maxSourceBytes,
}: FunctionEditorProps) {
	const extensions = useLanguageExtension("javascript");
	const readOnly = Boolean(stored && (stored.source === null || stored.bound_by.length > 0));
	const sourceBytes = new TextEncoder().encode(draft.source).length;

	return (
		<Stack gap="xl">
			{stored && (
				<Group gap="xs">
					<Badge variant="light">{RUNTIME_LABEL[stored.runtime]}</Badge>
					<Badge
						variant="light"
						color="slate"
					>
						revision {stored.revision}
					</Badge>
					<Text
						fz="xs"
						c="slate"
					>
						{formatSize(stored.artifact_bytes)}, definition{" "}
						{shortDigest(stored.definition_sha256)}
					</Text>
				</Group>
			)}
			{stored && stored.bound_by.length > 0 && (
				<Alert
					color="yellow"
					title="A transaction binding pins this function"
				>
					{stored.bound_by.join(", ")} names this function by its digest, so it cannot be
					changed or removed here.
				</Alert>
			)}
			{stored && stored.source === null ? (
				<Alert title="A WebAssembly module">
					This function is a compiled module of {formatSize(stored.artifact_bytes)}. It
					can be run here; its module is not text, so it is written with the engine's own
					clients.
				</Alert>
			) : (
				<Section
					title="Source"
					description="One JavaScript expression that evaluates to a function of the input. It runs in the engine's sandbox with no network, files or clock."
				>
					<CodeEditor
						value={draft.source}
						readOnly={readOnly}
						lineNumbers
						extensions={extensions}
						mih={180}
						data-testid="function-source"
						onChange={(source) => onDraft({ ...draft, source })}
					/>
					<Text
						fz="xs"
						mt={4}
						c={sourceBytes > maxSourceBytes ? "red" : "slate"}
					>
						{formatSize(sourceBytes)} of {formatSize(maxSourceBytes)}
					</Text>
				</Section>
			)}
			<Section
				title="Input and output"
				description="The typed shape the engine holds each side to. A value outside its shape is refused before the function runs, or after."
			>
				<SimpleGrid cols={{ base: 1, md: 2 }}>
					<ShapeField
						label="Input shape"
						text={shapes.input}
						testId="function-input-shape"
						onText={(input, shape) => {
							onShapes({ ...shapes, input });
							if (shape && !readOnly) {
								onDraft({ ...draft, input_shape: shape });
							}
						}}
					/>
					<ShapeField
						label="Output shape"
						text={shapes.output}
						testId="function-output-shape"
						onText={(output, shape) => {
							onShapes({ ...shapes, output });
							if (shape && !readOnly) {
								onDraft({ ...draft, output_shape: shape });
							}
						}}
					/>
				</SimpleGrid>
			</Section>
			<Section
				title="Limits"
				description="What one run may use. The engine refuses limits outside its own bounds."
			>
				<SimpleGrid cols={{ base: 2, md: 3 }}>
					{LIMITS.map(({ field, label, hint }) => (
						<NumberInput
							key={field}
							label={label}
							description={hint}
							min={1}
							allowDecimal={false}
							allowNegative={false}
							disabled={readOnly}
							value={draft.limits[field]}
							onChange={(value) =>
								typeof value === "number" &&
								onDraft({ ...draft, limits: { ...draft.limits, [field]: value } })
							}
						/>
					))}
				</SimpleGrid>
			</Section>
		</Stack>
	);
}

/** The two shapes of a draft as the text an editor starts from. */
export const shapesOf = (draft: FunctionDraft) => ({
	input: shapeText(draft.input_shape),
	output: shapeText(draft.output_shape),
});

/** A small button row's worth of what cannot be saved yet, in words. */
export function draftProblem(
	draft: FunctionDraft,
	shapes: { input: string; output: string },
	maxSourceBytes: number,
): string | undefined {
	if (!draft.source.trim()) {
		return "The source is empty";
	}
	if (new TextEncoder().encode(draft.source).length > maxSourceBytes) {
		return "The source is larger than the engine accepts";
	}
	if (!parseShape(shapes.input).ok || !parseShape(shapes.output).ok) {
		return "A shape cannot be read";
	}
	return undefined;
}
