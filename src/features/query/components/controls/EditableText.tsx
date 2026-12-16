import { Text, TextInput } from "@mantine/core";
import type { KeyboardEvent } from "react";
import { ON_FOCUS_SELECT, ON_STOP_PROPAGATION } from "~/shared/util/text/helpers";
import classes from "./EditableText.module.scss";

export interface EditableTextProps {
	value: string;
	editing: boolean;
	onEditing: (editing: boolean) => void;
	onChange: (value: string) => void;
}

/** A name that a double click turns into a field: Enter keeps it, Escape does not. */
export function EditableText({ value, editing, onEditing, onChange }: EditableTextProps) {
	if (!editing) {
		return (
			<Text
				w="100%"
				ta="start"
				truncate
				onDoubleClick={(event) => {
					event.stopPropagation();
					onEditing(true);
				}}
			>
				{value}
			</Text>
		);
	}
	// Before the row it is in, which would take a space for a click or a drag.
	const onKeyDownCapture = (event: KeyboardEvent<HTMLInputElement>) => {
		event.stopPropagation();
		if (event.key === "Escape") event.currentTarget.value = value;
		if (event.key === "Enter" || event.key === "Escape") event.currentTarget.blur();
	};
	return (
		<TextInput
			autoFocus
			w="100%"
			variant="unstyled"
			aria-label="Name"
			defaultValue={value}
			classNames={{ input: classes.input }}
			onKeyDownCapture={onKeyDownCapture}
			onPointerDown={ON_STOP_PROPAGATION}
			onFocus={ON_FOCUS_SELECT}
			onBlur={(event) => {
				if (event.currentTarget.value !== value) onChange(event.currentTarget.value);
				onEditing(false);
			}}
		/>
	);
}
