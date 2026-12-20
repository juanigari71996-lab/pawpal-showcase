/**
 * Barrios for the location picker (fallback when the user doesn't share their location).
 * Coordinates are approximate neighbourhood centres: enough to sort sitters by distance.
 * `city` must match the sitters' city field ("Buenos Aires" / "Montevideo").
 */
export interface Barrio {
  name: string;
  city: "Buenos Aires" | "Montevideo";
  lat: number;
  lng: number;
}

const BA: Array<[string, number, number]> = [
  ["Agronomía", -34.5925, -58.4917],
  ["Almagro", -34.6106, -58.4204],
  ["Balvanera", -34.6094, -58.4021],
  ["Barracas", -34.6447, -58.3832],
  ["Belgrano", -34.5627, -58.4583],
  ["Boedo", -34.6302, -58.4176],
  ["Caballito", -34.6186, -58.441],
  ["Chacarita", -34.588, -58.454],
  ["Coghlan", -34.56, -58.475],
  ["Colegiales", -34.5747, -58.4497],
  ["Constitución", -34.6278, -58.3842],
  ["Flores", -34.6333, -58.4639],
  ["Floresta", -34.6283, -58.4831],
  ["La Boca", -34.6345, -58.3631],
  ["La Paternal", -34.5978, -58.4686],
  ["Liniers", -34.642, -58.525],
  ["Mataderos", -34.6578, -58.5025],
  ["Monserrat", -34.6125, -58.382],
  ["Monte Castro", -34.62, -58.505],
  ["Nueva Pompeya", -34.65, -58.42],
  ["Núñez", -34.545, -58.463],
  ["Palermo", -34.5781, -58.4265],
  ["Parque Avellaneda", -34.645, -58.48],
  ["Parque Chacabuco", -34.635, -58.437],
  ["Parque Chas", -34.585, -58.479],
  ["Parque Patricios", -34.637, -58.402],
  ["Puerto Madero", -34.6111, -58.3628],
  ["Recoleta", -34.5875, -58.3974],
  ["Retiro", -34.5925, -58.375],
  ["Saavedra", -34.554, -58.487],
  ["San Cristóbal", -34.623, -58.402],
  ["San Nicolás", -34.6037, -58.3816],
  ["San Telmo", -34.6214, -58.3731],
  ["Vélez Sársfield", -34.631, -58.493],
  ["Versalles", -34.631, -58.52],
  ["Villa Crespo", -34.599, -58.438],
  ["Villa del Parque", -34.605, -58.49],
  ["Villa Devoto", -34.601, -58.513],
  ["Villa General Mitre", -34.611, -58.468],
  ["Villa Lugano", -34.675, -58.473],
  ["Villa Luro", -34.638, -58.502],
  ["Villa Ortúzar", -34.58, -58.468],
  ["Villa Pueyrredón", -34.581, -58.503],
  ["Villa Real", -34.62, -58.525],
  ["Villa Riachuelo", -34.69, -58.47],
  ["Villa Santa Rita", -34.615, -58.481],
  ["Villa Soldati", -34.665, -58.445],
  ["Villa Urquiza", -34.573, -58.487],
  // Zona norte cercana (los cuidadores de ahí cargan "Buenos Aires" como ciudad)
  ["Vicente López", -34.527, -58.476],
  ["Olivos", -34.51, -58.496],
  ["Martínez", -34.493, -58.506],
  ["San Isidro", -34.472, -58.528],
  ["San Fernando", -34.442, -58.556],
  ["Tigre", -34.426, -58.58],
  ["Nordelta", -34.403, -58.643],
];

const MVD: Array<[string, number, number]> = [
  ["Aguada", -34.89, -56.19],
  ["Barrio Sur", -34.91, -56.195],
  ["Buceo", -34.9, -56.13],
  ["Carrasco", -34.885, -56.055],
  ["Centro", -34.906, -56.191],
  ["Cerro", -34.888, -56.26],
  ["Ciudad Vieja", -34.907, -56.208],
  ["Cordón", -34.903, -56.178],
  ["Jacinto Vera", -34.88, -56.173],
  ["La Blanqueada", -34.888, -56.153],
  ["La Comercial", -34.889, -56.173],
  ["Malvín", -34.89, -56.105],
  ["Malvín Norte", -34.878, -56.11],
  ["Palermo", -34.911, -56.18],
  ["Parque Batlle", -34.896, -56.155],
  ["Parque Rodó", -34.914, -56.168],
  ["Pocitos", -34.91, -56.15],
  ["Prado", -34.858, -56.205],
  ["Punta Carretas", -34.923, -56.159],
  ["Punta Gorda", -34.895, -56.08],
  ["Sayago", -34.835, -56.215],
  ["Tres Cruces", -34.895, -56.167],
  ["Unión", -34.875, -56.14],
  ["Villa Biarritz", -34.918, -56.153],
];

export const BARRIOS: Barrio[] = [
  ...BA.map(([name, lat, lng]) => ({ name, city: "Buenos Aires" as const, lat, lng })),
  ...MVD.map(([name, lat, lng]) => ({ name, city: "Montevideo" as const, lat, lng })),
];

/** Strip accents and case so "nunez" finds "Núñez". */
export function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/** Closest known barrio to a point (used to label a GPS location), or null if none within ~4 km. */
export function barrioCercano(lat: number, lng: number): Barrio | null {
  let best: Barrio | null = null;
  let bestD = Infinity;
  for (const b of BARRIOS) {
    const dLat = (b.lat - lat) * 111;
    const dLng = (b.lng - lng) * 111 * Math.cos((lat * Math.PI) / 180);
    const d = Math.sqrt(dLat * dLat + dLng * dLng);
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return bestD <= 4 ? best : null;
}
