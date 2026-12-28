/** The project a window path is inside (`/runtime/<id>/…`), if any. */
export function projectOfPath(path: string): string | null {
	const [first, id] = path.split("/").filter(Boolean);
	return first === "runtime" && id ? decodeURIComponent(id) : null;
}
