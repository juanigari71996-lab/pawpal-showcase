// Negocios en Explorar (PM 18/11): "pedir a los negocios que suban fotos también". Steps that make a business
// profile look good in Explorar; the business panel shows them as a bar (components/business/progreso-negocio.tsx).
// Photos first: Explorar puts the businesses with photos first (convex/businesses.ts, negociosParaExplorar).

export const FOTOS_MINIMAS = 3;
export const DESCRIPCION_MINIMA = 60;

export type NegocioParaProgreso = {
  businessType: string;
  description?: string;
  address?: string;
  logoUrl?: string;
  galleryUrls?: string[];
  services: unknown[];
  operatingHours?: unknown;
  productosVisibles?: number;
};

export type PasoNegocio = {
  id: "fotos" | "logo" | "descripcion" | "oferta" | "horarios" | "direccion";
  label: string;
  hecho: boolean;
  link: string;
};

export function pasosNegocio(b: NegocioParaProgreso): PasoNegocio[] {
  const fotos = b.galleryUrls?.length ?? 0;
  const faltanFotos = FOTOS_MINIMAS - fotos;
  const esTienda = b.businessType === "petshop";
  return [
    {
      id: "fotos",
      label: fotos === 0 ? "Subí 3 fotos de tu lugar" : `Subí ${faltanFotos} ${faltanFotos === 1 ? "foto" : "fotos"} más de tu lugar`,
      hecho: fotos >= FOTOS_MINIMAS,
      link: "/business/profile#fotos",
    },
    { id: "logo", label: "Subí tu logo", hecho: !!b.logoUrl, link: "/business/profile#logo" },
    {
      id: "descripcion",
      label: "Contá qué hacés y qué te diferencia",
      hecho: (b.description?.trim().length ?? 0) >= DESCRIPCION_MINIMA,
      link: "/business/profile#info",
    },
    {
      id: "oferta",
      label: esTienda ? "Publicá tus productos o servicios" : "Publicá tus servicios con precio",
      hecho: b.services.length > 0 || (b.productosVisibles ?? 0) > 0,
      link: esTienda ? "/business/publicaciones?publicar=producto" : "/business/publicaciones?publicar=servicio",
    },
    { id: "horarios", label: "Poné tus horarios", hecho: !!b.operatingHours, link: "/business/profile#horarios" },
    { id: "direccion", label: "Poné la dirección", hecho: !!b.address?.trim(), link: "/business/profile#info" },
  ];
}
