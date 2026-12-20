import { useEffect } from "react";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import { divIcon } from "leaflet";
import { Link } from "react-router";
import { Star } from "lucide-react";
import { getCityCoords } from "@/lib/city-coords";
import { useCurrency } from "@/lib/currency-context";
import { currencyForCity } from "@/lib/cities";
import "leaflet/dist/leaflet.css";
import { userIcon } from "@/components/search/map-icons";

// Custom paw-pin SVG marker for sitters
function makeSitterIcon(rating: number) {
  const color = rating >= 4.5 ? "#059669" : rating >= 3 ? "#d97706" : "#6b7280";
  return divIcon({
    html: `
      <div style="
        width:40px;height:40px;border-radius:50% 50% 50% 0;
        background:${color};transform:rotate(-45deg);
        box-shadow:0 2px 8px rgba(0,0,0,0.3);
        display:flex;align-items:center;justify-content:center;
        border:3px solid white;
      ">
        <span style="transform:rotate(45deg);font-size:16px;">🐾</span>
      </div>`,
    className: "",
    iconSize: [40, 40],
    iconAnchor: [20, 40],
    popupAnchor: [0, -44],
  });
}

// Recenter the map whenever the city (or the user's location) changes
function MapRecenter({ city, userCoords }: { city: string; userCoords?: { lat: number; lng: number } | null }) {
  const map = useMap();
  const lat = userCoords?.lat;
  const lng = userCoords?.lng;
  useEffect(() => {
    const coords: [number, number] = lat != null && lng != null ? [lat, lng] : getCityCoords(city);
    map.setView(coords, 13, { animate: true });
  }, [city, lat, lng, map]);
  return null;
}

interface SitterMapProps {
  city: string;
  /** Saved location: the map centres on it and shows a blue dot */
  userCoords?: { lat: number; lng: number } | null;
  sitters: Array<{
    user: { _id: string; name: string; city?: string | null; latitude?: number | null; longitude?: number | null; avatarUrl?: string | null };
    profile: { rating: number; reviewCount: number };
    services: Array<{ name: string; price?: number | null; basePrice?: number | null }>;
  }> | undefined;
}

export function SitterMap({ city, sitters, userCoords }: SitterMapProps) {
  const { convertPrice } = useCurrency();
  const cityCoords: [number, number] = userCoords ? [userCoords.lat, userCoords.lng] : getCityCoords(city);

  return (
    <div className="w-full h-[calc(100dvh-200px)] rounded-3xl overflow-hidden border border-gray-200 shadow-sm">
      <MapContainer
        center={cityCoords}
        zoom={13}
        style={{ height: "100%", width: "100%" }}
        scrollWheelZoom
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapRecenter city={city} userCoords={userCoords} />
        {userCoords && <Marker position={[userCoords.lat, userCoords.lng]} icon={userIcon} interactive={false} zIndexOffset={1000} />}

        {sitters?.filter((s) => s.user.latitude != null && s.user.longitude != null).map((sitter) => {
          const coords = [sitter.user.latitude!, sitter.user.longitude!] as [number, number];

          const price = sitter.services[0]?.basePrice ?? sitter.services[0]?.price ?? 0;
          const rating = sitter.profile.rating;

          return (
            <Marker
              key={sitter.user._id}
              position={coords}
              icon={makeSitterIcon(rating)}
            >
              <Popup minWidth={200}>
                <div className="space-y-2 py-1">
                  <p className="font-bold text-sm leading-tight">{sitter.user.name}</p>
                  <div className="flex items-center gap-1 text-amber-500">
                    <Star className="w-3 h-3 fill-current" />
                    <span className="text-xs font-medium text-gray-700">
                      {rating > 0 ? rating.toFixed(1) : "Nuevo"}
                      {sitter.profile.reviewCount > 0 && (
                        <span className="text-gray-400"> ({sitter.profile.reviewCount})</span>
                      )}
                    </span>
                  </div>
                  {price > 0 && (
                    <p className="text-xs text-gray-600">
                      Desde <span className="font-semibold text-emerald-600">{convertPrice(price, currencyForCity(sitter.user.city ?? city))}</span>
                    </p>
                  )}
                  <Link
                    to={`/sitter/${sitter.user._id}`}
                    className="block mt-2 text-center text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg py-1.5 px-3 transition-colors"
                  >
                    Ver perfil
                  </Link>
                </div>
              </Popup>
            </Marker>
          );
        })}

        {sitters && sitters.filter((s) => s.user.latitude == null || s.user.longitude == null).length > 0 && (
          <div className="absolute bottom-4 left-4 right-4 z-[1000] bg-white/90 backdrop-blur-sm rounded-xl px-4 py-2.5 text-center shadow-md border border-gray-100">
            <p className="text-xs text-gray-500">
              {sitters.filter((s) => s.user.latitude == null || s.user.longitude == null).length} cuidador(es) no se muestran porque no tienen ubicación verificada.
            </p>
          </div>
        )}
      </MapContainer>
    </div>
  );
}
