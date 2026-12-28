import { TextInput, type TextInputProps } from "@mantine/core";
import { adapter } from "~/platform/current-adapter";
import { bindingOf, labelOf } from "~/shell/commands/keys";

export interface KeybindInputProps extends Omit<TextInputProps, "value" | "onChange"> {
	value: string[];
	onChange: (binding: string[]) => void;
}

/** Records the keys a person presses in it, which then do nothing else. */
export function KeybindInput({ value, onChange, ...input }: KeybindInputProps) {
	return (
		<TextInput
			{...input}
			readOnly
			value={value.map((key) => labelOf(key, adapter.platform)).join(" + ")}
			onKeyDown={(event) => {
				event.preventDefault();
				event.stopPropagation();
				const binding = bindingOf(event.nativeEvent, adapter.platform);
				if (binding) onChange(binding);
			}}
			styles={{
				input: {
					fontSize: "var(--mantine-font-size-lg)",
					fontFamily: "var(--mantine-font-family-monospace)",
				},
			}}
		/>
	);
}
