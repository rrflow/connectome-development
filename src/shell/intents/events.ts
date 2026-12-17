import { createEventBus } from "~/hooks/state/event";
import type { IntentTarget } from "~/shared/types";

/** Records of the open project were changed. */
export const RecordsChangedEvent = createEventBus();

/** Something was asked of the window; `consumeIntent` says what. */
export const IntentEvent = createEventBus();

/** The window should show another view of the open project. */
export const NavigateViewEvent = createEventBus<IntentTarget>();

/** The open query tab should hold this script. */
export const SetQueryEvent = createEventBus<string>();
