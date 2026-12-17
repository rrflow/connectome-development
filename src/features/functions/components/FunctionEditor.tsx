import {
	Alert,
	Badge,
	Button,
	Group,
	NumberInput,
	SimpleGrid,
	Stack,
	Text,
	Textarea,
} from "@mantine/core";
import { useMutation } from "@tanstack/react-query";
import type { FunctionDraft, FunctionLimits, RrdFunction } from "~/rrflow/functions/catalogue";
import { formatSize, shortDigest } from "~/shared/lib/format";
import { useLanguageExtension } from "~/shared/ui/code/useLanguageExtension";
import { CodeEditor } from "~/shared/ui/editor/CodeEditor";
import { Section } from "~/shared/ui/Section";
import { parseShape, RUNTIME_LABEL, shapeText } from "../services/drafts";
import { formatSource } from "../services/format";
import { ShapeEditor } from "./ShapeEditor";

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
	maxDescriptionBytes: number;
}

const bytes = (text: string) => new TextEncoder().encode(text).length;

const LIMITS: { field: keyof FunctionLimits; label: string; hint: string }[] = [
	{ field: "max_input_bytes", label: "Input bytes", hint: "The largest input it accepts" },
	{ field: "max_output_bytes", label: "Output bytes", hint: "The largest output it may give" },
	{ field: "memory_bytes", label: "Memory bytes", hint: "What the sandbox may hold" },
	{ field: "stack_bytes", label: "Stack bytes", hint: "Smaller than memory" },
	{ field: "max_interrupts", label: "Interrupts", hint: "JavaScript's step budget" },
	{ field: "max_fuel", label: "Fuel", hint: "WebAssembly's step budget" },
];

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
	maxDescriptionBytes,
}: FunctionEditorProps) {
	const layOut = useMutation({
		mutationFn: formatSource,
		onSuccess: (source) => onDraft({ ...draft, source }),
	});
	const extensions = useLanguageExtension("javascript");
	const readOnly = Boolean(stored && stored.source === null);
	const sourceBytes = bytes(draft.source);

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
			<Textarea
				label="What it is for"
				placeholder="Doubles a score, for the ranking."
				autosize
				minRows={1}
				maxRows={6}
				disabled={readOnly}
				value={draft.description}
				error={
					bytes(draft.description) > maxDescriptionBytes
						? `At most ${formatSize(maxDescriptionBytes)}`
						: undefined
				}
				onChange={(event) => onDraft({ ...draft, description: event.currentTarget.value })}
			/>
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
					rightSection={
						<Button
							size="compact-sm"
							variant="subtle"
							loading={layOut.isPending}
							onClick={() => layOut.mutate(draft.source)}
						>
							Format
						</Button>
					}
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
					{layOut.isError && layOut.variables === draft.source && (
						<Text
							fz="xs"
							c="red"
						>
							It was left as it is: {String(layOut.error.message).split("\n")[0]}
						</Text>
					)}
				</Section>
			)}
			<Section
				title="Input and output"
				description="The typed shape the engine holds each side to. A value outside its shape is refused before the function runs, or after."
			>
				<SimpleGrid cols={{ base: 1, md: 2 }}>
					<ShapeEditor
						label="Input shape"
						text={shapes.input}
						testId="function-input-shape"
						disabled={readOnly}
						onText={(input, shape) => {
							onShapes({ ...shapes, input });
							if (shape && !readOnly) {
								onDraft({ ...draft, input_shape: shape });
							}
						}}
					/>
					<ShapeEditor
						label="Output shape"
						text={shapes.output}
						testId="function-output-shape"
						disabled={readOnly}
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
	maxDescriptionBytes: number,
): string | undefined {
	if (!draft.source.trim()) {
		return "The source is empty";
	}
	if (bytes(draft.source) > maxSourceBytes) {
		return "The source is larger than the engine accepts";
	}
	if (bytes(draft.description) > maxDescriptionBytes) {
		return "What it is for is longer than the engine accepts";
	}
	if (!parseShape(shapes.input).ok || !parseShape(shapes.output).ok) {
		return "A shape cannot be read";
	}
	return undefined;
}
