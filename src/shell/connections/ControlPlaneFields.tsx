import { PasswordInput, Stack, TextInput } from "@mantine/core";
import type { ConnectionFieldsProps } from "./fields";

/** Where an enterprise control plane answers, and the token it knows this person by. */
export const ControlPlaneFields = ({ value, onChange }: ConnectionFieldsProps) => (
	<Stack>
		<TextInput
			label="Control-plane host"
			placeholder="control.example.com"
			value={value.endpoint.host}
			onChange={({ currentTarget: { value: host } }) =>
				onChange((draft) => {
					draft.endpoint.host = host.trim();
				})
			}
		/>
		<PasswordInput
			label="Enterprise access token"
			placeholder="rrf_ent_…"
			value={value.controlToken ?? ""}
			onChange={({ currentTarget: { value: token } }) =>
				onChange((draft) => {
					draft.controlToken = token;
				})
			}
		/>
	</Stack>
);
