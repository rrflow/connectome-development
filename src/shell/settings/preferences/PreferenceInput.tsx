import { type BoxProps, Checkbox, NumberInput, Select } from "@mantine/core";
import type { ConnectomeSettings } from "~/shell/config/model/settings";
import { useConfigStore } from "~/shell/stores/config";
import type { PreferenceControl } from "./model";

export interface PreferenceInputProps extends BoxProps {
	/** The preference's name, for whoever cannot see the row it is in. */
	label: string;
	control: PreferenceControl;
	/** Small enough for a row of the command palette. */
	compact?: boolean;
}

/** The field that changes one preference. */
export function PreferenceInput({ label, control, compact, ...box }: PreferenceInputProps) {
	const { group, key } = control.setting;
	const value: unknown = useConfigStore(
		(state) => state.settings[group][key as keyof ConnectomeSettings[typeof group]],
	);
	const change = (next: unknown) =>
		useConfigStore.getState().updateSettings(group, { [key]: next });
	const shared = { ...box, "aria-label": label, size: compact ? "xs" : undefined };

	switch (control.kind) {
		case "toggle":
			return (
				<Checkbox
					{...box}
					aria-label={label}
					checked={value === true}
					onChange={(event) => change(event.currentTarget.checked)}
				/>
			);
		case "number":
			return (
				<NumberInput
					{...shared}
					value={value as number}
					min={control.min}
					max={control.max}
					allowDecimal={false}
					// An emptied field is being typed in; it is not a number yet.
					onChange={(next) => typeof next === "number" && change(next)}
				/>
			);
		case "choice":
			return (
				<Select
					{...shared}
					data={control.options}
					value={value as string}
					allowDeselect={false}
					onChange={(next) => next !== null && change(next)}
				/>
			);
		case "step":
			return (
				<Select
					{...shared}
					data={control.options}
					value={String(value)}
					allowDeselect={false}
					onChange={(next) => next !== null && change(Number(next))}
				/>
			);
	}
}
