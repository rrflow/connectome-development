import { Alert, Button, Code, CopyButton, Group, Stack, Text } from "@mantine/core";
import type { AccessChangeResult } from "../services/access";

export type IssuedKey = NonNullable<AccessChangeResult["issued"]>[number];

interface AccessIssuedKeyProps {
	issued: IssuedKey;
	onDone: () => void;
}

/**
 * A key the engine has just issued. The engine keeps only its digest, so this
 * is the one time it can be read; it is held here and nowhere else.
 */
export function AccessIssuedKey({ issued, onDone }: AccessIssuedKeyProps) {
	return (
		<Alert
			color="yellow"
			title={`The key for ${issued.principal_id}. It is shown once.`}
		>
			<Stack gap="xs">
				<Text fz="sm">
					The engine keeps only a digest of it and cannot show it again. Save it now; if
					it is lost, replace the key.
				</Text>
				<Code
					block
					data-testid="issued-key"
				>
					{issued.credential}
				</Code>
				<Group gap="xs">
					<CopyButton value={issued.credential}>
						{({ copied, copy }) => (
							<Button
								variant="light"
								onClick={copy}
							>
								{copied ? "Copied" : "Copy key"}
							</Button>
						)}
					</CopyButton>
					<Button
						variant="subtle"
						onClick={onDone}
					>
						I have saved it
					</Button>
				</Group>
			</Stack>
		</Alert>
	);
}
