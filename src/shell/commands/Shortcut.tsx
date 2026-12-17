import { Group, Kbd, type KbdProps } from "@mantine/core";
import { BindingKeys } from "~/shell/commands/BindingKeys";

export interface ShortcutProps extends Omit<KbdProps, "children"> {
	value: string[];
}

/** The keys that run something, as a keyboard shows them. */
export function Shortcut({ value, ...rest }: ShortcutProps) {
	return (
		<Kbd
			py={1}
			px="sm"
			{...rest}
		>
			<Group
				gap="xs"
				wrap="nowrap"
			>
				<BindingKeys binding={value} />
			</Group>
		</Kbd>
	);
}
