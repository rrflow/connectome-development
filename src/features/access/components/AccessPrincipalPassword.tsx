import { Button, Group, Paper, PasswordInput, Stack, Text } from "@mantine/core";
import { useEffect, useState } from "react";
import { setPassword } from "../services/access";
import { type AccessChange, passwordProblem } from "../services/changes";
import type { AccessPrincipal } from "../services/snapshot";
import { AccessChangeBar, type AccessTarget } from "./AccessChangeBar";

interface AccessPrincipalPasswordProps {
	target: AccessTarget;
	principal: AccessPrincipal;
}

/**
 * Gives a principal a password to sign in with by name, or takes it away. The
 * engine stores only a verifier, made in Connectome's native process; nothing
 * typed here is kept once the change is applied.
 */
export function AccessPrincipalPassword({ target, principal }: AccessPrincipalPasswordProps) {
	const [password, setTyped] = useState("");
	const [repeated, setRepeated] = useState("");
	const [clearing, setClearing] = useState(false);
	const reset = () => {
		setTyped("");
		setRepeated("");
		setClearing(false);
	};
	// Another principal, or a new stored revision, starts with nothing typed.
	// biome-ignore lint/correctness/useExhaustiveDependencies: reset on the principal and revision
	useEffect(reset, [principal.id, target.revision]);

	const typing = password !== "" || repeated !== "";
	const problem = passwordProblem(password, repeated);
	const clear: AccessChange[] = [{ change: "clear_password", principal_id: principal.id }];
	const ends = "Its open sessions would end.";

	return (
		<Paper p="md">
			<Text fw={700}>Password</Text>
			<Text
				fz="sm"
				c="slate"
				mt={4}
			>
				{principal.has_password
					? `${principal.id} can sign in with its name and a password.`
					: `${principal.id} has no password; it signs in with its key.`}{" "}
				The engine keeps only a verifier of a password, never the password.
			</Text>
			<Stack
				gap="sm"
				mt="sm"
			>
				<Group
					align="flex-end"
					grow
				>
					<PasswordInput
						label={principal.has_password ? "New password" : "Password"}
						aria-label={`Password for ${principal.id}`}
						autoComplete="new-password"
						value={password}
						onChange={(event) => {
							setTyped(event.currentTarget.value);
							setClearing(false);
						}}
					/>
					<PasswordInput
						label="The same again"
						aria-label={`Password for ${principal.id}, again`}
						autoComplete="new-password"
						value={repeated}
						onChange={(event) => setRepeated(event.currentTarget.value)}
					/>
				</Group>
				{typing && (
					<AccessChangeBar
						target={target}
						changes={[]}
						problem={problem}
						describe={() =>
							`${principal.id} would sign in with this password from now on. ${ends}`
						}
						onApplied={reset}
						run={{
							// The password is not part of the key: a new one is asked again by typing.
							key: `password:${principal.id}:${password.length}:${repeated.length}`,
							preview: () =>
								setPassword(
									target.profile,
									target.revision,
									principal.id,
									password,
									false,
								),
							apply: () =>
								setPassword(
									target.profile,
									target.revision,
									principal.id,
									password,
									true,
								),
						}}
					/>
				)}
				{principal.has_password && !typing && (
					<Group gap="xs">
						<Button
							color="red"
							variant={clearing ? "filled" : "light"}
							onClick={() => setClearing(!clearing)}
						>
							Take the password away
						</Button>
					</Group>
				)}
				{clearing && !typing && (
					<AccessChangeBar
						target={target}
						changes={clear}
						problem={null}
						describe={() =>
							`${principal.id} could no longer sign in with a password, only with its key. ${ends}`
						}
						onApplied={reset}
					/>
				)}
			</Stack>
		</Paper>
	);
}
