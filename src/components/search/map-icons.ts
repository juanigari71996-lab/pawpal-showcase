import { divIcon } from "leaflet";

/** Blue dot for "you are here". */
export const userIcon = divIcon({
  html: `<div style="width:18px;height:18px;border-radius:50%;background:#2563EB;border:3px solid white;box-shadow:0 0 0 6px rgba(37,99,235,0.18),0 2px 6px rgba(0,0,0,0.3);"></div>`,
  className: "",
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});
