import { InputLabel, type InputLabelProps } from "@mantine/core";

/** The name above a field, or above anything that stands where a field would. */
export const Label = (props: InputLabelProps) => (
	<InputLabel
		c="bright"
		fw={600}
		mb={4}
		data-variant="filled"
		{...props}
	/>
);
