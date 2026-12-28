import { Button, type ButtonProps, Group, Modal, Text } from "@mantine/core";
import {
	createContext,
	type PropsWithChildren,
	type ReactNode,
	useContext,
	useEffect,
	useRef,
	useState,
} from "react";
import { useSetting } from "../../config/useSetting.ts";
import { useStable } from "../../shared/hooks/useStable.ts";
import { PrimaryTitle } from "../text/PrimaryTitle";

/** Words, or words about the thing that is asked about. */
type Words<T> = ReactNode | ((about: T) => ReactNode);

export interface ConfirmationOptions<T> {
	title?: Words<T>;
	message: Words<T>;
	dismissText?: Words<T>;
	confirmText?: Words<T>;
	confirmProps?: ButtonProps;
	/** Holding Shift answers yes without the question being asked. */
	skippable?: boolean;
	onConfirm: (about: T) => void;
	onDismiss?: () => void;
}

interface Question {
	title: ReactNode;
	message: ReactNode;
	dismiss: ReactNode;
	confirm: ReactNode;
	confirmProps?: ButtonProps;
	onConfirm: () => void;
	onDismiss?: () => void;
}

const AskContext = createContext<((question: Question, skippable: boolean) => void) | null>(null);

/** Asks before something is done that a person may not want. */
export function useConfirmation<T = void>(options: ConfirmationOptions<T>): (about: T) => void {
	const ask = useContext(AskContext);
	if (!ask) throw new Error("useConfirmation needs a ConfirmationProvider around it");
	return useStable((about: T) => {
		const say = (words: Words<T>) => (typeof words === "function" ? words(about) : words);
		ask(
			{
				title: say(options.title ?? "Are you sure?"),
				message: say(options.message),
				dismiss: say(options.dismissText ?? "Close"),
				confirm: say(options.confirmText ?? "Continue"),
				confirmProps: options.confirmProps,
				onConfirm: () => options.onConfirm(about),
				onDismiss: options.onDismiss,
			},
			options.skippable ?? false,
		);
	});
}

/**
 * Whether Shift was held at the last press of a key or the pointer. Each press
 * says so itself, so a Shift let go in another window is not held here.
 */
function useShiftHeld() {
	const held = useRef(false);
	useEffect(() => {
		const pressed = (event: KeyboardEvent | PointerEvent) => {
			held.current = event.shiftKey;
		};
		window.addEventListener("pointerdown", pressed, true);
		window.addEventListener("keydown", pressed, true);
		return () => {
			window.removeEventListener("pointerdown", pressed, true);
			window.removeEventListener("keydown", pressed, true);
		};
	}, []);
	return held;
}

/** Holds the one window that asks. Its words stay while it fades out. */
export function ConfirmationProvider({ children }: PropsWithChildren) {
	const [question, setQuestion] = useState<Question>();
	const [opened, setOpened] = useState(false);
	const [enterConfirms] = useSetting("behavior", "enterConfirms");
	const shift = useShiftHeld();

	const ask = useStable((asked: Question, skippable: boolean) => {
		if (skippable && shift.current) return asked.onConfirm();
		setQuestion(asked);
		setOpened(true);
	});
	/** Answers once: a second press while the window fades does nothing. */
	const answer = (act?: () => void) => {
		if (!opened) return;
		setOpened(false);
		act?.();
	};

	return (
		<AskContext.Provider value={ask}>
			{children}
			<Modal
				opened={opened}
				onClose={() => answer(question?.onDismiss)}
				zIndex={210}
				title={<PrimaryTitle>{question?.title}</PrimaryTitle>}
			>
				<Text
					component="div"
					fz="lg"
				>
					{question?.message}
				</Text>
				<Group
					mt="xl"
					justify="space-between"
				>
					<Button
						data-autofocus={enterConfirms ? undefined : true}
						color="obsidian"
						onClick={() => answer(question?.onDismiss)}
					>
						{question?.dismiss}
					</Button>
					<Button
						data-autofocus={enterConfirms || undefined}
						color="red"
						variant="filled"
						{...question?.confirmProps}
						onClick={() => answer(question?.onConfirm)}
					>
						{question?.confirm}
					</Button>
				</Group>
			</Modal>
		</AskContext.Provider>
	);
}
