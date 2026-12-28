import {
	ActionIcon,
	type ActionIconProps,
	createPolymorphicComponent,
	Stack,
	Text,
	Tooltip,
	type TooltipProps,
} from "@mantine/core";
import { type ComponentPropsWithoutRef, forwardRef, type ReactNode } from "react";

/** How long the pointer rests on a button before its name is shown, in milliseconds. */
const NAME_AFTER = 300;

export interface ActionButtonProps
	extends ActionIconProps,
		Omit<ComponentPropsWithoutRef<"button">, keyof ActionIconProps> {
	/** What it does. Shown on hover, and read out. */
	label: string;
	/** More about it, under its name. */
	description?: ReactNode;
	tooltipProps?: Partial<TooltipProps>;
}

const Button = forwardRef<HTMLButtonElement, ActionButtonProps>((props, ref) => {
	const { label, description, tooltipProps, ...button } = props;
	return (
		<Tooltip
			openDelay={NAME_AFTER}
			maw={description ? 175 : undefined}
			multiline={Boolean(description)}
			label={
				description ? (
					<Stack gap={2}>
						<Text>{label}</Text>
						<Text
							size="sm"
							opacity={0.75}
						>
							{description}
						</Text>
					</Stack>
				) : (
					label
				)
			}
			{...tooltipProps}
		>
			<ActionIcon
				{...button}
				ref={ref}
				aria-label={label}
			/>
		</Tooltip>
	);
});

/** A button that is only a picture, which says what it does when asked. */
export const ActionButton = createPolymorphicComponent<"button", ActionButtonProps>(Button);
