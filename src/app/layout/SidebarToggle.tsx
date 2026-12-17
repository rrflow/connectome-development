import { iconChevronRight } from "~/shared/assets/icons";
import { ActionButton } from "~/shared/ui/controls/ActionButton";
import { Icon } from "~/shared/ui/icon/Icon";
import { useInterfaceStore } from "~/shell/stores/interface";

/** Opens the sidebar over the page, in a window too narrow to have it beside. */
export function SidebarToggle() {
	const opened = useInterfaceStore((state) => state.overlaySidebar);
	return (
		<ActionButton
			size="lg"
			hiddenFrom="md"
			label="Toggle sidebar"
			aria-expanded={opened}
			onClick={() => useInterfaceStore.getState().setOverlaySidebar(!opened)}
		>
			<Icon path={iconChevronRight} />
		</ActionButton>
	);
}
