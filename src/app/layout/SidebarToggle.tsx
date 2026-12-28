import { useInterfaceStore } from "~/config/stores/interface";
import { iconChevronRight } from "~/shared/assets/icons";
import { ActionButton } from "~/ui/controls/ActionButton";
import { Icon } from "~/ui/icon/Icon";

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
