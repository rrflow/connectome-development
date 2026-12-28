import { Button, Group, PasswordInput, Text, TextInput } from "@mantine/core";
import { useState } from "react";
import { iconAccount, iconKey } from "~/shared/assets/icons";
import { Icon } from "~/shared/ui/icon/Icon";

/**
 * A principal's name and password, as the native connect takes them beside the
 * endpoint and instance. The native process holds the password for as long as
 * the window lives.
 */
export interface RrdPasswordSignIn {
	principal: string;
	password: string;
}

interface PasswordSignInProps {
	/** Whether the engine has answered, so a sign-in can be tried. */
	ready: boolean;
	opening: boolean;
	onSignIn: (typed: RrdPasswordSignIn) => void;
}

/**
 * Signs in with a principal's name and password, for an engine whose access
 * gives that principal one. The password goes to Connectome's native process,
 * which keeps it only while this window lives; it is not saved anywhere.
 */
export function PasswordSignIn({ ready, opening, onSignIn }: PasswordSignInProps) {
	const [principal, setPrincipal] = useState("");
	const [password, setPassword] = useState("");
	const typed = principal.trim() !== "" && password !== "";
	const submit = () => {
		if (!ready || !typed) return;
		onSignIn({ principal: principal.trim(), password });
		setPassword("");
	};
	return (
		<>
			<Text
				fz="sm"
				mt="lg"
			>
				Or sign in with a name and a password, if someone who manages this engine's access
				gave you one. The password is not saved; you type it again after the app restarts.
			</Text>
			<Group
				mt="xs"
				align="flex-end"
			>
				<TextInput
					flex={1}
					label="Name"
					placeholder="ada"
					autoComplete="username"
					leftSection={<Icon path={iconAccount} />}
					value={principal}
					onChange={(event) => setPrincipal(event.currentTarget.value)}
				/>
				<PasswordInput
					flex={1}
					label="Password"
					autoComplete="current-password"
					leftSection={<Icon path={iconKey} />}
					value={password}
					onChange={(event) => setPassword(event.currentTarget.value)}
					onKeyDown={(event) => {
						if (event.key === "Enter") submit();
					}}
				/>
				<Button
					disabled={!ready || !typed}
					loading={opening}
					onClick={submit}
				>
					Sign in
				</Button>
			</Group>
		</>
	);
}
