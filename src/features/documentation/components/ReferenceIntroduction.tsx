import { Button, Group, SimpleGrid, Stack, Text, UnstyledButton } from "@mantine/core";
import { adapter } from "~/platform";
import { iconOpen } from "~/shared/assets/icons";
import {
	ENGINE_DOCS,
	ENGINE_REFERENCES,
	EXAMPLE_LANGUAGES,
	exampleLanguage,
} from "~/shared/config/example-languages";
import { Icon } from "~/shared/ui/icon/Icon";
import { Section } from "~/shared/ui/Section";
import { useSetting } from "~/shell/config/useSetting";
import classes from "./style.module.scss";

const open = (docs: string) => adapter.openUrl(`${ENGINE_DOCS}/${docs}`);

/**
 * What a client is and where to get one: a tile for each language RRFlow
 * ships a client for, which sets the language every example on this page is
 * shown in, and a link to that client's own reference in the engine's
 * repository.
 */
export function ReferenceIntroduction() {
	const [saved, setSaved] = useSetting("behavior", "docsLanguage");
	const language = exampleLanguage(saved);
	const chosen = EXAMPLE_LANGUAGES.find((entry) => entry.value === language);

	return (
		<Section
			title="Clients"
			description="An application talks to this engine over its public HTTP and WebSocket protocol, either directly (the CLI examples use curl) or through one of RRFlow's clients, which build each call from the same operation catalogue this page reads. Pick a language to see every example on this page in it."
		>
			<Stack gap="md">
				<SimpleGrid
					cols={{ base: 2, xs: 3, sm: 6 }}
					spacing="sm"
					role="radiogroup"
					aria-label="Client language"
				>
					{EXAMPLE_LANGUAGES.map((entry) => (
						<UnstyledButton
							key={entry.value}
							role="radio"
							aria-checked={entry.value === language}
							className={classes.languageTile}
							data-active={entry.value === language || undefined}
							onClick={() => setSaved(entry.value)}
						>
							<Text fw={600}>{entry.label}</Text>
							<Text
								size="xs"
								c={entry.value === language ? "inherit" : "slate"}
							>
								{entry.title}
							</Text>
						</UnstyledButton>
					))}
				</SimpleGrid>
				{chosen && (
					<Group>
						<Button
							variant="light"
							rightSection={<Icon path={iconOpen} />}
							onClick={() => open(chosen.docs)}
						>
							Visit the {chosen.label} reference
						</Button>
					</Group>
				)}
				<Stack gap={4}>
					<Text fw={600}>Learn more</Text>
					{ENGINE_REFERENCES.map((reference) => (
						<Group
							key={reference.docs}
							gap="xs"
							wrap="nowrap"
						>
							<Button
								variant="subtle"
								size="compact-sm"
								rightSection={<Icon path={iconOpen} />}
								onClick={() => open(reference.docs)}
							>
								{reference.label}
							</Button>
							<Text
								size="sm"
								c="slate"
							>
								{reference.description}
							</Text>
						</Group>
					))}
				</Stack>
			</Stack>
		</Section>
	);
}
