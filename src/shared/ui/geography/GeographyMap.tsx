import "leaflet/dist/leaflet.css";
import { Paper } from "@mantine/core";
import { geoJSON, type Map as LeafletMap, Icon as Marker } from "leaflet";
import iconUrl from "leaflet/dist/images/marker-icon.png";
import iconRetinaUrl from "leaflet/dist/images/marker-icon-2x.png";
import shadowUrl from "leaflet/dist/images/marker-shadow.png";
import { useEffect, useMemo, useRef } from "react";
import { GeoJSON, MapContainer, TileLayer } from "react-leaflet";
import { type GeoShape, geoJsonOf } from "./shape";

// Leaflet looks for its pictures beside its stylesheet, where a bundle has none.
Reflect.deleteProperty(Marker.Default.prototype, "_getIconUrl");
Marker.Default.mergeOptions({ iconUrl, iconRetinaUrl, shadowUrl });

/** How close the map is to a point, and at most to a box. */
const CLOSEST = 15;

/** A point or a box on a map that shows all of it. Its pictures come from openstreetmap.org. */
export default function GeographyMap({ value }: { value: GeoShape }) {
	const map = useRef<LeafletMap>(null);
	const shape = useMemo(() => geoJsonOf(value), [value]);
	const bounds = useMemo(() => geoJSON(shape).getBounds(), [shape]);

	useEffect(() => {
		map.current?.fitBounds(bounds, { maxZoom: CLOSEST });
	}, [bounds]);

	return (
		<Paper
			radius="md"
			my="md"
			w="100%"
			h="100%"
		>
			<MapContainer
				ref={map}
				zoom={CLOSEST}
				center={bounds.getCenter()}
				scrollWheelZoom={false}
				style={{ width: "100%", height: "100%", borderRadius: "inherit" }}
			>
				<TileLayer
					url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
					attribution="Map tiles &copy; OpenStreetMap contributors, loaded from openstreetmap.org"
				/>
				<GeoJSON
					key={JSON.stringify(shape)}
					data={shape}
				/>
			</MapContainer>
		</Paper>
	);
}
