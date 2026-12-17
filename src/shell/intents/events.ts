import { createEventBus } from "~/shared/ui/hooks/event-bus";

/** Records of the open project were changed. */
export const RecordsChangedEvent = createEventBus();

/** Something was asked of the window; `consumeIntent` says what. */
export const IntentEvent = createEventBus();

/** The window should show another view of the open project, by its path under the project. */
export const NavigateViewEvent = createEventBus<string>();

/** The open query tab should hold this script. */
export const SetQueryEvent = createEventBus<string>();
