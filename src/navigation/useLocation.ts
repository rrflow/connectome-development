import { useRouter, useRouterState } from "@tanstack/react-router";
import { useMemo } from "react";
import { useStable } from "../shared/hooks/useStable.ts";

export type Navigate = (to: string, options?: { replace?: boolean }) => void;

/**
 * Whether an address is the one a pattern describes. A segment that starts
 * with `:` stands for any one segment, and so does `*`.
 */
export function matchesAddress(pattern: string, path: string): boolean {
	const segments = (address: string) => address.split("?")[0]?.split("/").filter(Boolean) ?? [];
	const expected = segments(pattern);
	const actual = segments(path);
	return (
		expected.length === actual.length &&
		expected.every(
			(segment, index) =>
				segment === "*" || segment.startsWith(":") || segment === actual[index],
		)
	);
}

/** The address of this window, without what follows `?`, and how to go to another. */
export function useAbsoluteLocation(): [string, Navigate] {
	const { history } = useRouter();
	const path = useRouterState({ select: (state) => state.location.pathname });
	const navigate = useStable<Navigate>((to, options) =>
		options?.replace ? history.replace(to) : history.push(to),
	);
	return [path, navigate];
}

/** Whether this window is at any of the addresses. */
export function useRouteMatcher(patterns: string[]): boolean {
	const [path] = useAbsoluteLocation();
	return patterns.some((pattern) => matchesAddress(pattern, path));
}

/** What follows `?` in the address, by name. */
export function useSearchParams(): Record<string, string> {
	const search = useRouterState({ select: (state) => state.location.searchStr });
	return useMemo(() => Object.fromEntries(new URLSearchParams(search)), [search]);
}
