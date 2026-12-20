// Tienda fase 1 (23/11): textos compartidos entre el panel del negocio, el perfil público y el admin.
// Los límites tienen que coincidir con convex/tienda.ts.

export const CATEGORIAS_PRODUCTO = [
  { value: "alimento", label: "Alimento" },
  { value: "accesorios", label: "Accesorios" },
  { value: "higiene", label: "Higiene" },
  { value: "juguetes", label: "Juguetes" },
  { value: "salud", label: "Salud" },
  { value: "otros", label: "Otros" },
] as const;

export type CategoriaProducto = (typeof CATEGORIAS_PRODUCTO)[number]["value"];

export const etiquetaCategoria = (c: string) => CATEGORIAS_PRODUCTO.find((x) => x.value === c)?.label ?? "Otros";

export const MAX_PRODUCTOS = 50;
export const MAX_NOMBRE_PRODUCTO = 80;
export const MAX_DESCRIPCION_PRODUCTO = 400;
export const MAX_MENSAJE_TIENDA = 1000;

/** Nombres de los tipos de negocio (iguales en el registro, la lista, el perfil y el admin). */
export const TIPOS_NEGOCIO: Record<string, string> = {
  petshop: "Pet shop",
  hotel: "Hotel canino",
  kennel: "Guardería",
  trainer: "Entrenador",
  groomer: "Peluquería",
  daycare: "Centro de día",
  vet: "Veterinaria",
  other: "Negocio",
};

/** Primer mensaje de "Lo quiero" (la persona lo puede cambiar antes de mandarlo). */
export function mensajeLoQuiero(negocio: string, producto: string, precio: string) {
  return `¡Hola ${negocio}! Vi en PawPal "${producto}" (${precio}) y lo quiero. ¿Lo tienen disponible? ¿Cómo hago para pagarlo y recibirlo o retirarlo?`;
}
