import { useEffect } from "react";
import { MapContainer, TileLayer, Marker, useMap } from "react-leaflet";
import { divIcon, latLngBounds } from "leaflet";
import "leaflet/dist/leaflet.css";
import { userIcon } from "@/components/search/map-icons";

const pinIcon = divIcon({
  html: `<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;background:#006B54;transform:rotate(-45deg);border:2px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;"><span style="transform:rotate(45deg);font-size:12px;">🐾</span></div>`,
  className: "",
  iconSize: [28, 28],
  iconAnchor: [14, 28],
});

/** Zooms so you and the closest sitters (list is already sorted by distance) fit in the card. */
function Encuadre({ points }: { points: Array<[number, number]> }) {
  const map = useMap();
  const key = JSON.stringify(points);
  useEffect(() => {
    if (points.length < 2) return;
    map.fitBounds(latLngBounds(points), { padding: [28, 28], maxZoom: 15, animate: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

/**
 * Small static map for Explorar: you + the nearby sitters. Not draggable (the page scrolls over it);
 * tapping the card opens the full map.
 */
export default function MapaCercano({
  center,
  sitters,
}: {
  center: { lat: number; lng: number };
  sitters: Array<{ user: { _id: string; latitude?: number | null; longitude?: number | null } }>;
}) {
  const pins = sitters.filter((s) => s.user?.latitude != null && s.user?.longitude != null);
  return (
    <MapContainer
      center={[center.lat, center.lng]}
      zoom={13}
      style={{ height: "100%", width: "100%" }}
      zoomControl={false}
      dragging={false}
      scrollWheelZoom={false}
      doubleClickZoom={false}
      touchZoom={false}
      keyboard={false}
      boxZoom={false}
      attributionControl={false}
    >
      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <Encuadre points={[[center.lat, center.lng], ...pins.slice(0, 5).map((s) => [s.user.latitude!, s.user.longitude!] as [number, number])]} />
      <Marker position={[center.lat, center.lng]} icon={userIcon} interactive={false} zIndexOffset={1000} />
      {pins.map((s) => (
        <Marker key={s.user._id} position={[s.user.latitude!, s.user.longitude!]} icon={pinIcon} interactive={false} />
      ))}
    </MapContainer>
  );
}
