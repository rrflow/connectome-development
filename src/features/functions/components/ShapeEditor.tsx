import {
	Button,
	Checkbox,
	Group,
	NumberInput,
	SegmentedControl,
	Select,
	Stack,
	Text,
	TextInput,
} from "@mantine/core";
import { useMemo, useState } from "react";
import type { FunctionShape } from "~/rrflow/functions/catalogue";
import { useLanguageExtension } from "~/shared/ui/code/useLanguageExtension";
import { CodeEditor } from "~/shared/ui/editor/CodeEditor";
import { parseShape, shapeText } from "../services/drafts";
import {
	newShape,
	propertiesOf,
	propertyNameProblem,
	SHAPES,
	type ShapeProperty,
	withProperties,
} from "../services/shapes";

interface ChooserProps {
	label: string;
	shape: FunctionShape;
	disabled: boolean;
	onChange: (shape: FunctionShape) => void;
}

/** A value's name; it is taken when the field is left, so typing never loses a value. */
function PropertyName(props: {
	name: string;
	others: string[];
	disabled: boolean;
	onName: (name: string) => void;
}) {
	const [typed, setTyped] = useState(props.name);
	const problem = propertyNameProblem(typed, props.others);
	return (
		<TextInput
			aria-label="Value name"
			value={typed}
			error={problem}
			disabled={props.disabled}
			spellCheck={false}
			onChange={(event) => setTyped(event.currentTarget.value)}
			onBlur={() => !problem && typed !== props.name && props.onName(typed)}
		/>
	);
}

/** The named values of an object, each with its own kind. */
function Properties({ shape, disabled, onChange }: Omit<ChooserProps, "label">) {
	const properties = propertiesOf(shape);
	const names = properties.map(({ name }) => name);
	const set = (next: ShapeProperty[]) => onChange(withProperties(shape, next));
	const change = (name: string, to: Partial<ShapeProperty>) =>
		set(properties.map((each) => (each.name === name ? { ...each, ...to } : each)));
	const free = () => {
		for (let count = 1; ; count++) {
			const name = count === 1 ? "value" : `value${count}`;
			if (!names.includes(name)) return name;
		}
	};
	return (
		<Stack
			gap="xs"
			pl="md"
		>
			{properties.map((property) => (
				<Stack
					key={property.name}
					gap={4}
					data-testid="shape-property"
				>
					<Group
						gap="xs"
						align="flex-start"
					>
						<PropertyName
							name={property.name}
							others={names.filter((name) => name !== property.name)}
							disabled={disabled}
							onName={(name) => change(property.name, { name })}
						/>
						<Checkbox
							mt={10}
							label="Required"
							checked={property.required}
							disabled={disabled}
							onChange={(event) =>
								change(property.name, { required: event.currentTarget.checked })
							}
						/>
						<Button
							mt={4}
							size="compact-sm"
							variant="subtle"
							color="red"
							disabled={disabled}
							onClick={() => set(properties.filter((each) => each !== property))}
						>
							Remove
						</Button>
					</Group>
					<ShapeChooser
						label={`What ${property.name} is`}
						shape={property.shape}
						disabled={disabled}
						onChange={(next) => change(property.name, { shape: next })}
					/>
				</Stack>
			))}
			<Group>
				<Button
					size="xs"
					variant="light"
					disabled={disabled}
					onClick={() =>
						set([
							...properties,
							{ name: free(), shape: newShape("string"), required: true },
						])
					}
				>
					Add a value
				</Button>
				<Checkbox
					label="Accept other values too"
					checked={shape.allow_additional_properties === true}
					disabled={disabled}
					onChange={(event) =>
						onChange({
							...shape,
							allow_additional_properties: event.currentTarget.checked,
						})
					}
				/>
			</Group>
		</Stack>
	);
}

/** Chooses what one value is, down through lists and objects. */
function ShapeChooser({ label, shape, disabled, onChange }: ChooserProps) {
	const limit = (field: string, name: string) => (
		<NumberInput
			w={150}
			aria-label={`${label}: ${name}`}
			suffix={` ${name}`}
			min={1}
			allowDecimal={false}
			allowNegative={false}
			disabled={disabled}
			value={shape[field] as number}
			onChange={(value) =>
				typeof value === "number" && value > 0 && onChange({ ...shape, [field]: value })
			}
		/>
	);
	return (
		<Stack gap="xs">
			<Group
				gap="xs"
				wrap="nowrap"
			>
				<Select
					flex={1}
					aria-label={label}
					data={[...SHAPES]}
					value={shape.shape}
					allowDeselect={false}
					disabled={disabled}
					onChange={(kind) => kind && kind !== shape.shape && onChange(newShape(kind))}
				/>
				{shape.shape === "string" && limit("max_bytes", "bytes at most")}
				{shape.shape === "list" && limit("max_items", "items at most")}
			</Group>
			{shape.shape === "list" && (
				<Stack
					gap="xs"
					pl="md"
				>
					<ShapeChooser
						label={`${label}: each item`}
						shape={shape.items as FunctionShape}
						disabled={disabled}
						onChange={(items) => onChange({ ...shape, items })}
					/>
				</Stack>
			)}
			{shape.shape === "object" && (
				<Properties
					shape={shape}
					disabled={disabled}
					onChange={onChange}
				/>
			)}
		</Stack>
	);
}

export interface ShapeEditorProps {
	label: string;
	/** The shape as text: what is stored, or what a person is part way through typing. */
	text: string;
	testId: string;
	disabled: boolean;
	onText: (text: string, shape: FunctionShape | undefined) => void;
}

/** One side of a function: chosen from lists, or written as the contract's JSON. */
export function ShapeEditor({ label, text, testId, disabled, onText }: ShapeEditorProps) {
	const [view, setView] = useState("choose");
	const extensions = useLanguageExtension("json");
	const parsed = useMemo(() => parseShape(text), [text]);
	const known = parsed.ok && SHAPES.some(({ value }) => value === parsed.value.shape);
	const choosing = view === "choose" && known;
	return (
		<Stack
			gap="xs"
			data-testid={testId}
		>
			<Group justify="space-between">
				<Text
					fz="sm"
					fw={600}
				>
					{label}
				</Text>
				<SegmentedControl
					size="xs"
					aria-label={`${label}: how to edit it`}
					data={[
						{ value: "choose", label: "Choose", disabled: !known },
						{ value: "json", label: "JSON" },
					]}
					value={choosing ? "choose" : "json"}
					onChange={setView}
				/>
			</Group>
			{choosing ? (
				<ShapeChooser
					label={label}
					shape={parsed.value}
					disabled={disabled}
					onChange={(shape) => onText(shapeText(shape), shape)}
				/>
			) : (
				<CodeEditor
					value={text}
					readOnly={disabled}
					extensions={extensions}
					mih={96}
					onChange={(next) => {
						const read = parseShape(next);
						onText(next, read.ok ? read.value : undefined);
					}}
				/>
			)}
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
