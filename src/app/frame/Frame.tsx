import { MantineProvider } from "@mantine/core";
import { ModalsProvider } from "@mantine/modals";
import { Notifications } from "@mantine/notifications";
import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ContextMenuProvider } from "mantine-contextmenu";
import type { PropsWithChildren } from "react";
import { ErrorBoundary } from "react-error-boundary";
import { bindQueryFocus } from "~/platform/visibility";
import { FeatureFlagsProvider } from "~/providers/FeatureFlags";
import { ConfirmationProvider } from "~/shared/ui/confirm/ConfirmationProvider";
import { THEME } from "~/shared/ui/theme/theme";
import { useChosenLook, useIsLight } from "~/shared/ui/theme/useColorScheme";
import { CommandsProvider } from "~/shell/commands/CommandsProvider";
import { CrashPage } from "./CrashPage";

// Every `refetchInterval` in the app stops while the window is hidden and
// fetches at once when it is shown again; app visibility has one owner.
bindQueryFocus(focusManager);

const QUERY_CLIENT = new QueryClient({
	defaultOptions: { queries: { refetchIntervalInBackground: false } },
});

/** Everything a window's contents stand in: the look, what is read, questions and commands. */
export function Frame({ children }: PropsWithChildren) {
	const isLight = useIsLight();
	const colorScheme = useChosenLook();

	return (
		<FeatureFlagsProvider>
			<QueryClientProvider client={QUERY_CLIENT}>
				<MantineProvider
					withCssVariables
					theme={THEME}
					forceColorScheme={colorScheme}
				>
					<Notifications containerWidth={400} />

					<ErrorBoundary
						FallbackComponent={CrashPage}
						onReset={() => location.reload()}
					>
						<ContextMenuProvider
							borderRadius="md"
							shadow={isLight ? "xs" : "0 6px 12px 2px rgba(0, 0, 0, 0.25)"}
							submenuDelay={250}
						>
							<ConfirmationProvider>
								<ModalsProvider>
									<CommandsProvider>{children}</CommandsProvider>
								</ModalsProvider>
							</ConfirmationProvider>
						</ContextMenuProvider>
					</ErrorBoundary>
				</MantineProvider>
			</QueryClientProvider>
		</FeatureFlagsProvider>
	);
}
