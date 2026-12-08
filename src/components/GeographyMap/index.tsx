import "leaflet/dist/leaflet.css";

import { Paper } from "@mantine/core";
import { geoJSON as createGeoJSON, type Map as GeoMap, type LatLng, latLng } from "leaflet";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerIcon2 from "leaflet/dist/images/marker-icon-2x.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";
import { useEffect, useMemo, useRef } from "react";
import { GeoJSON, MapContainer, TileLayer } from "react-leaflet";
import { type GeoShape, geoJsonOf } from "./shape";

// Leaflet looks for its marker images relative to its stylesheet; point it at the bundled ones.
delete (window.L.Icon.Default.prototype as any)._getIconUrl;

window.L.Icon.Default.mergeOptions({
	iconRetinaUrl: markerIcon2,
	iconUrl: markerIcon,
	shadowUrl: markerShadow,
});

const convertCoordsToLatLng = (point: [number, number] | [number, number, number]): LatLng => {
	return latLng({ lat: point[1], lng: point[0] });
};

const DEFAULT_ZOOM = 15;

export type GeographyMapProps = {
	value: GeoShape;
};

/** A point or box on a map, fitted to it. */
export const GeographyMap = ({ value }: GeographyMapProps) => {
	const ref = useRef<GeoMap>(null);
	const data = useMemo(() => geoJsonOf(value), [value]);
	const bounds = useMemo(
		() => createGeoJSON(data, { coordsToLatLng: convertCoordsToLatLng }).getBounds(),
		[data],
	);

	useEffect(() => {
		ref.current?.fitBounds(bounds, { maxZoom: DEFAULT_ZOOM });
	}, [bounds]);

	return (
		<Paper
			radius="md"
			my="md"
			pos="relative"
			style={{
				display: "flex",
				justifyContent: "center",
				alignItems: "center",
				width: "100%",
				height: "100%",
			}}
		>
			<MapContainer
				ref={ref}
				zoom={DEFAULT_ZOOM}
				center={bounds.getCenter()}
				scrollWheelZoom={false}
				style={{
					width: "100%",
					height: "inherit",
					borderRadius: "inherit",
				}}
			>
				<TileLayer
					url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
					attribution="Map tiles &copy; OpenStreetMap contributors, loaded from openstreetmap.org"
				/>
				<GeoJSON
					key={JSON.stringify(data)}
					data={data}
				/>
			</MapContainer>
		</Paper>
	);
};

export default GeographyMap;
