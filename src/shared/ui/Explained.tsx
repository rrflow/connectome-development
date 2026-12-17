import { ActionIcon, Group, Popover, Text } from "@mantine/core";
import { useDebouncedCallback } from "@mantine/hooks";
import { Children, isValidElement, type PropsWithChildren, type ReactNode, useState } from "react";
import { iconHelp } from "~/shared/assets/icons";
import { Icon } from "~/shared/ui/icon/Icon";

/** How long the pointer may be off the mark on its way to the explanation, in milliseconds. */
const LEAVE_AFTER = 150;

export interface ExplainedProps {
	/** What is explained, where the title itself does not say: the button is "About Claims". */
	about?: string;
	help: ReactNode;
}

/** What a title says, without the glossary terms and other elements around its words. */
const words = (title: ReactNode): string =>
	Children.toArray(title)
		.map((part) =>
			isValidElement<PropsWithChildren>(part) ? words(part.props.children) : String(part),
		)
		.join("");

/**
 * A title with what it means one step away: resting on the mark beside it, a
 * press, or reaching it with the keyboard opens the explanation, and Escape
 * closes it. Only for what a thing is. What a person has to know before they
 * act, what went wrong and what the engine answered stay on the page.
 */
export function Explained({ about, help, children }: PropsWithChildren<ExplainedProps>) {
	const [opened, setOpened] = useState(false);
	const leave = useDebouncedCallback(() => setOpened(false), LEAVE_AFTER);
	const enter = () => {
		leave.cancel();
		setOpened(true);
	};
	const pointer = { onMouseEnter: enter, onMouseLeave: leave };
	return (
		<Group
			gap="xs"
			wrap="nowrap"
		>
			{children}
			<Popover
				opened={opened}
				onChange={setOpened}
				position="bottom-start"
				width={360}
				shadow="md"
				withinPortal
			>
				<Popover.Target>
					<ActionIcon
						{...pointer}
						size="sm"
						c="obsidian"
						aria-label={`About ${about ?? words(children)}`}
						// Not when a dialog that opens hands it the focus: only for the keyboard.
						onFocus={(event) => {
							if (event.currentTarget.matches(":focus-visible")) enter();
						}}
						onBlur={leave}
						onClick={enter}
						onKeyDown={(event) => {
							if (event.key === "Escape") setOpened(false);
						}}
					>
						<Icon path={iconHelp} />
					</ActionIcon>
				</Popover.Target>
				<Popover.Dropdown {...pointer}>
					<Text
						component="div"
						size="sm"
					>
						{help}
					</Text>
				</Popover.Dropdown>
			</Popover>
		</Group>
	);
}
