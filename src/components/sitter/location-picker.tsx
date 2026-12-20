import { useEffect } from "react";
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from "react-leaflet";
import { divIcon } from "leaflet";
import { getCityCoords } from "@/lib/city-coords";
import "leaflet/dist/leaflet.css";

const pinIcon = divIcon({
  html: `<div style="width:32px;height:32px;border-radius:50% 50% 50% 0;background:#006B54;transform:rotate(-45deg);border:3px solid white;box-shadow:0 2px 8px rgba(0,0,0,0.3)"></div>`,
  className: "",
  iconSize: [32, 32],
  iconAnchor: [16, 32],
});

interface LocationPickerProps {
  city: string;
  lat: number | null;
  lng: number | null;
  onChange: (lat: number, lng: number) => void;
}

function TapToPlace({ onChange }: { onChange: LocationPickerProps["onChange"] }) {
  useMapEvents({
    click: (e) => onChange(e.latlng.lat, e.latlng.lng),
  });
  return null;
}

// Moves the map when the pin or city lands outside the visible area (GPS button, city change).
// A tap on the map is always inside it, so tapping never jumps the view.
function Recenter({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    if (!map.getBounds().contains(center)) map.setView(center, map.getZoom(), { animate: true });
  }, [center[0], center[1], map]);
  return null;
}

/** Map where the sitter taps (or drags the pin) to set the spot clients see on the Explorar map. */
export function LocationPicker({ city, lat, lng, onChange }: LocationPickerProps) {
  const hasPin = lat != null && lng != null;
  const center: [number, number] = hasPin ? [lat, lng] : getCityCoords(city);

  return (
    <div className="isolate h-64 w-full overflow-hidden rounded-xl border border-pp-border">
      <MapContainer center={center} zoom={hasPin ? 16 : 13} style={{ height: "100%", width: "100%" }}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Recenter center={center} />
        <TapToPlace onChange={onChange} />
        {hasPin && (
          <Marker
            position={[lat, lng]}
            icon={pinIcon}
            draggable
            eventHandlers={{
              dragend: (e) => {
                const p = e.target.getLatLng();
                onChange(p.lat, p.lng);
              },
            }}
          />
        )}
      </MapContainer>
    </div>
  );
}
