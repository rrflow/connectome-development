/*
 * A geo row's shape. The engine keeps a point or a bounding box
 * (`rrd/contract` DataGeoValue) and returns it as plain columns: `longitude`
 * and `latitude` for a point, `southwest_*` and `northeast_*` for a box.
 */

export interface GeoPoint {
	longitude: number;
	latitude: number;
}

export type GeoShape =
	| ({ kind: "point" } & GeoPoint)
	| { kind: "box"; southwest: GeoPoint; northeast: GeoPoint };

function number(text: string | undefined): number | null {
	if (text === undefined || text === "" || text === "null") return null;
	const parsed = Number(text);
	return Number.isFinite(parsed) ? parsed : null;
}

/** The shape a geo row holds, from its values, or null when it holds none. */
export function geoShapeOf(values: Record<string, string>): GeoShape | null {
	const longitude = number(values.longitude);
	const latitude = number(values.latitude);
	if (longitude !== null && latitude !== null) return { kind: "point", longitude, latitude };
	const corners = [
		number(values.southwest_longitude),
		number(values.southwest_latitude),
		number(values.northeast_longitude),
		number(values.northeast_latitude),
	];
	if (corners.some((corner) => corner === null)) return null;
	const [swLongitude, swLatitude, neLongitude, neLatitude] = corners as number[];
	return {
		kind: "box",
		southwest: { longitude: swLongitude, latitude: swLatitude },
		northeast: { longitude: neLongitude, latitude: neLatitude },
	};
}

/** The shape as GeoJSON, longitude first, for the map. */
export function geoJsonOf(shape: GeoShape) {
	if (shape.kind === "point") {
		return { type: "Point" as const, coordinates: [shape.longitude, shape.latitude] };
	}
	const { southwest: sw, northeast: ne } = shape;
	return {
		type: "Polygon" as const,
		coordinates: [
			[
				[sw.longitude, sw.latitude],
				[ne.longitude, sw.latitude],
				[ne.longitude, ne.latitude],
				[sw.longitude, ne.latitude],
				[sw.longitude, sw.latitude],
			],
		],
	};
}

/** The shape's coordinates in words, to four decimal places. */
export function geoLabel(shape: GeoShape): string {
	const at = (point: GeoPoint) =>
		`Longitude: ${point.longitude.toFixed(4)}, Latitude: ${point.latitude.toFixed(4)}`;
	return shape.kind === "point"
		? at(shape)
		: `Southwest ${at(shape.southwest)}; northeast ${at(shape.northeast)}`;
}

/** One coordinate in degrees, minutes and seconds, such as `51° 30' 25.9" N`. */
function sexagesimal(value: number, positive: string, negative: string): string {
	const tenths = Math.round(Math.abs(value) * 36000);
	const degrees = Math.floor(tenths / 36000);
	const minutes = Math.floor((tenths % 36000) / 600);
	const seconds = (tenths % 600) / 10;
	const clock = `${String(minutes).padStart(2, "0")}' ${seconds.toFixed(1).padStart(4, "0")}"`;
	return `${degrees}° ${clock} ${value < 0 ? negative : positive}`;
}

/** A point in degrees, minutes and seconds, latitude first; the origin is named. */
export function degreesText({ longitude, latitude }: GeoPoint): string {
	if (longitude === 0 && latitude === 0) return "0° N, 0° E (Null Island)";
	return `${sexagesimal(latitude, "N", "S")}, ${sexagesimal(longitude, "E", "W")}`;
}
