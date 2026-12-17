import { Box, type BoxProps } from "@mantine/core";
import type { PropsWithChildren } from "react";

export interface FormProps extends BoxProps {
	onSubmit: () => void;
}

/** Fields that are sent together, by Enter in any of them or by the form's button. */
export const Form = ({ onSubmit, ...box }: PropsWithChildren<FormProps>) => (
	<Box
		{...box}
		component="form"
		onSubmit={(event) => {
			event.preventDefault();
			onSubmit();
		}}
	/>
);
