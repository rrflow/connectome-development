import { useForceUpdate } from "@mantine/hooks";
import dayjs from "dayjs";
import { useVisibleInterval } from "~/features/query/editor/components/controls/useVisibleInterval";

/** The smallest step the wording has ("a minute ago"); a unit, not a setting. */
const MINUTE_MS = 60_000;

/** How long ago something was, said again each minute while the window is seen. */
export function RelativeTime({ value }: { value: number }) {
	useVisibleInterval(useForceUpdate(), MINUTE_MS);
	const ago = dayjs(value).fromNow();
	return ago.charAt(0).toUpperCase() + ago.slice(1);
}
