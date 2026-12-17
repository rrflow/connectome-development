/* Parsers that come without types of their own. */

declare module "@lezer/php" {
	export const parser: import("@lezer/lr").LRParser;
}

declare module "@fig/lezer-bash" {
	export const parser: import("@lezer/lr").LRParser;
}
