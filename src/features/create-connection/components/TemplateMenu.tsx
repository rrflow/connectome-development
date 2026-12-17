import { Box, Button, Menu, Text, ThemeIcon } from "@mantine/core";
import { adapter } from "~/platform";
import { iconChevronDown, iconChevronRight, iconHomePlus } from "~/shared/assets/icons";
import { USER_ICONS } from "~/shared/assets/user-icons";
import { Icon } from "~/shared/ui/icon/Icon";
import type { Template } from "~/shell/config/model/connection";
import { servedTemplate } from "~/shell/connections/templates";
import { dispatchIntent } from "~/shell/intents/intents";
import { useConfigStore } from "~/shell/stores/config";
import { useServingStore } from "~/shell/stores/serving";

const TemplateIcon = ({ path }: { path: string }) => (
	<ThemeIcon
		color="obsidian"
		variant="light"
		radius="xs"
		mr="xs"
	>
		<Icon path={path} />
	</ThemeIcon>
);

/** Fills the form from a template: one a person made, or the engram this desktop serves. */
export function TemplateMenu({ onApply }: { onApply: (template: Template) => void }) {
	const served = useServingStore((state) => state.servedEngram);
	const templates = useConfigStore((state) => state.settings.templates.list);
	return (
		<Menu position="bottom-end">
			<Menu.Target>
				<Button
					color="violet"
					rightSection={<Icon path={iconChevronDown} />}
				>
					Apply template
				</Button>
			</Menu.Target>
			<Menu.Dropdown miw={200}>
				{adapter.isServeSupported && served && (
					<>
						<Menu.Item
							leftSection={<TemplateIcon path={iconHomePlus} />}
							onClick={() => onApply(servedTemplate(served))}
						>
							<Box>
								<Text
									c="bright"
									fw={500}
									lh={1}
								>
									Served engram
								</Text>
								<Text fz="sm">The engram Connectome is serving</Text>
							</Box>
						</Menu.Item>
						<Menu.Divider />
					</>
				)}
				{templates.map((template) => (
					<Menu.Item
						key={template.id}
						leftSection={<TemplateIcon path={USER_ICONS[template.icon]} />}
						onClick={() => onApply(template)}
					>
						<Text
							c="bright"
							fw={500}
						>
							{template.name}
						</Text>
					</Menu.Item>
				))}
				{templates.length > 0 && <Menu.Divider />}
				<Menu.Item
					rightSection={<Icon path={iconChevronRight} />}
					onClick={() => dispatchIntent("open-settings", { tab: "templates" })}
				>
					Manage templates
				</Menu.Item>
			</Menu.Dropdown>
		</Menu>
	);
}
