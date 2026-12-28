import { Text } from "@mantine/core";
import { adapter } from "~/platform/current-adapter";
import {
	iconCommand,
	iconKeyboardControl,
	iconKeyboardOption,
	iconKeyboardShift,
} from "~/shared/assets/icons";
import { Icon } from "~/ui/icon/Icon";
import { labelOf } from "./keys";

/** The keys with a picture of their own, by what is printed on them. */
const PICTURES: Record<string, string> = {
	Command: iconCommand,
	Ctrl: iconKeyboardControl,
	Alt: iconKeyboardOption,
	Shift: iconKeyboardShift,
};

/** The keys of a binding, in a row. */
export function BindingKeys({ binding }: { binding: string[] }) {
	return binding.map((key) => {
		const label = labelOf(key, adapter.platform);
		const picture = PICTURES[label];
		return picture ? (
			<Icon
				key={key}
				size="sm"
				path={picture}
			/>
		) : (
			<Text
				key={key}
				fz="lg"
			>
				{label}
			</Text>
		);
	});
}
