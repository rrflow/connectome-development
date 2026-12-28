import type { PlatformAdapter } from "./adapter";
import { BrowserAdapter } from "./browser/browser";
import { ContainerAdapter } from "./browser/container";
import { DesktopAdapter } from "./desktop/desktop";

const inContainer = import.meta.env.VITE_Connectome_DOCKER === "true";
const inWindow = !inContainer && "__TAURI_INTERNALS__" in window;

/** The desktop, with everything only it can do; undefined in a page. */
export const desktop = inWindow ? new DesktopAdapter() : undefined;

/** Where Connectome runs. */
export const adapter: PlatformAdapter =
	desktop ?? (inContainer ? new ContainerAdapter() : new BrowserAdapter());

export const isDesktop = desktop !== undefined;
