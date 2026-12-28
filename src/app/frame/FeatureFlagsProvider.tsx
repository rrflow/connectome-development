import { FeatureFlagProvider } from "@theopensource-company/feature-flags/react";
import { type PropsWithChildren, useEffect } from "react";
import { featureFlags } from "../../config/feature-flags.ts";
import { useConfigStore } from "../../config/stores/config.ts";

export function FeatureFlagsProvider({ children }: PropsWithChildren) {
	const fromConfig = useConfigStore((s) => s.featureFlags);
	const setFeatureFlag = useConfigStore((s) => s.setFeatureFlag);

	useEffect(() => {
		featureFlags.subscribe(setFeatureFlag);

		return () => {
			featureFlags.unsubscribe(setFeatureFlag);
		};
	}, [setFeatureFlag]);

	return (
		<FeatureFlagProvider
			featureFlags={featureFlags}
			hydratedOverrides={(flag) => fromConfig[flag]}
		>
			{children}
		</FeatureFlagProvider>
	);
}
