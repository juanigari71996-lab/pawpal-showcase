// 10/12/2026: la app ya no tiene una lista cerrada de 17 ciudades. La lista completa de Argentina y Uruguay está en
// src/lib/localidades.ts (País > Provincia/Departamento > Ciudad). Acá quedan la ciudad por defecto y la moneda.
import { paisDe } from "./localidades";

export const DEFAULT_CITY = "Buenos Aires";

export type LocalCurrency = "ARS" | "UYU";

/** Moneda en la que cobra un cuidador: la de su país (Uruguay: UYU, el resto: ARS). */
export function currencyForCity(city?: string | null): LocalCurrency {
  return paisDe(city) === "Uruguay" ? "UYU" : "ARS";
}

/**
 * Las 17 ciudades de antes (las de más movimiento). Ya no limitan nada: la app acepta cualquier ciudad de
 * src/lib/localidades.ts. Quedan para las pruebas del servidor y como "principales".
 */
export const CITIES = [
  {
    country: "Argentina",
    cities: ["Buenos Aires", "Córdoba", "Rosario", "Mendoza", "La Plata", "Tucumán", "Mar del Plata", "Salta", "Santa Fe", "San Juan"],
  },
  {
    country: "Uruguay",
    cities: ["Montevideo", "Salto", "Paysandú", "Las Piedras", "Rivera", "Maldonado", "Punta del Este"],
  },
] as const;

export const ALL_CITIES = CITIES.flatMap((g) => g.cities);
