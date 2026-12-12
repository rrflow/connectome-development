import { Button, Group, Paper, Stack, Text } from "@mantine/core";
import { useEffect, useState } from "react";
import { type AccessChange, principalRemovalProblem } from "../services/changes";
import type { AccessPrincipal, RrdAccess } from "../services/snapshot";
import { AccessChangeBar, type AccessTarget } from "./AccessChangeBar";
import { AccessIssuedKey, type IssuedKey } from "./AccessIssuedKey";

interface AccessPrincipalKeyProps {
	target: AccessTarget;
	principal: AccessPrincipal;
	access: RrdAccess;
	onRemoved: () => void;
}

type Intent = "rekey" | "remove" | null;

/** Replaces one principal's key, or removes the principal. */
export function AccessPrincipalKey({
	target,
	principal,
	access,
	onRemoved,
}: AccessPrincipalKeyProps) {
	const [intent, setIntent] = useState<Intent>(null);
	const [issued, setIssued] = useState<IssuedKey | null>(null);
	// Another principal starts with nothing chosen and no key on screen.
	// biome-ignore lint/correctness/useExhaustiveDependencies: reset on the principal
	useEffect(() => {
		setIntent(null);
		setIssued(null);
	}, [principal.id]);

	const blocked = principalRemovalProblem(principal.id, access);
	const changes: AccessChange[] =
		intent === "rekey"
			? [{ change: "rotate_credential", principal_id: principal.id }]
			: intent === "remove"
				? [{ change: "remove_principal", principal_id: principal.id }]
				: [];

	return (
		<Paper p="md">
			<Text fw={700}>Key and removal</Text>
			<Text
				fz="sm"
				c="slate"
				mt={4}
			>
				Replacing the key ends every session opened with the old one. Removing{" "}
				{principal.id} ends its sessions and its key for good.
			</Text>
			<Stack
				gap="sm"
				mt="sm"
			>
				{issued && (
					<AccessIssuedKey
						issued={issued}
						onDone={() => setIssued(null)}
					/>
				)}
				<Group gap="xs">
					<Button
						variant={intent === "rekey" ? "filled" : "light"}
						onClick={() => setIntent(intent === "rekey" ? null : "rekey")}
					>
						Replace its key
					</Button>
					<Button
						color="red"
						variant={intent === "remove" ? "filled" : "light"}
						disabled={blocked !== null}
						title={blocked ?? `Remove ${principal.id}`}
						onClick={() => setIntent(intent === "remove" ? null : "remove")}
					>
						Remove {principal.id}
					</Button>
				</Group>
				{intent && (
					<AccessChangeBar
						target={target}
						changes={changes}
						problem={null}
						describe={(after) =>
							intent === "rekey"
								? `${principal.id} would get a new key (replacement number ${
										(after.principals.find((entry) => entry.id === principal.id)
											?.credential_revision ?? 1) - 1
									}), and its old key would stop working.`
								: `${principal.id} would be gone, leaving ${after.principals.length} principals.`
						}
						onApplied={(result) => {
							setIntent(null);
							if (intent === "remove") onRemoved();
							else setIssued(result.issued?.[0] ?? null);
						}}
					/>
				)}
			</Stack>
		</Paper>
	);
}
