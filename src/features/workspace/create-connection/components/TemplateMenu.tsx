import { Box, Button, Menu, Text, ThemeIcon } from "@mantine/core";
import type { Template } from "~/config/model/connection";
import { useConfigStore } from "~/config/stores/config";
import { adapter } from "~/platform/current-adapter";
import { useServingStore } from "~/rrflow/projects/serving";
import { iconChevronDown, iconChevronRight, iconHomePlus } from "~/shared/assets/icons";
import { USER_ICONS } from "~/shared/assets/user-icons";
import { dispatchIntent } from "~/shared/intents/intents";
import { servedTemplate } from "~/shell/connections/templates";
import { Icon } from "~/ui/icon/Icon";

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
