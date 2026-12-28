import { useEffect } from "react";
import { useConfigStore } from "~/config/stores/config";
import { callLog } from "~/rrflow/connection/call-log";

/**
 * Applies the two connection settings (record calls, how many to keep) to the
 * window's call log; every view of an open project runs it.
 */
export function useCallLogSettings() {
	const enabled = useConfigStore((state) => state.settings.behavior.recordDiagnostics);
	const size = useConfigStore((state) => state.settings.behavior.diagnosticsHistorySize);
	useEffect(() => callLog.configure(enabled, size), [enabled, size]);
}
