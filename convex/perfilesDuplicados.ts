// #94 (03/12/2026): cuidadores con más de una fila en sitterProfiles.
// correctGoogleSignupRole creaba un perfil de cuidador vacío aunque la cuenta ya tuviera uno (cuenta de Google que se
// sumó como cuidador y después volvió a tocar "Continuar con Google" en /signup/sitter). Perfil edita la primera fila
// (.first()), pero Inicio y Explorar miran la última, así que el cuidador completaba todo y nunca aparecía.
// revisar: solo lectura. unificar: con aplicar=false solo dice qué haría; con aplicar=true borra SOLO las filas vacías
// (sin descripción, sin galería, sin reservas ni reseñas) que sobran, deja la fila que la persona editó y rearma su fila
// de Explorar. Una fila sobrante que tenga algo cargado no se toca: queda en el informe para mirarla a mano.
import { internalMutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";
import { refrescarExplorar } from "./explorar";

type Fila = { _id: any; _creationTime: number; userId: any; bio?: string; galleryUrls?: string[]; completedBookings?: number; reviewCount?: number; updatedAt?: number };

function largoBio(p: Fila) {
  return String(p.bio ?? "").trim().length;
}

/** Vacía = como la crea el alta (nada que la persona haya cargado ni historial). */
export function filaVacia(p: Fila): boolean {
  return largoBio(p) === 0 && (p.galleryUrls ?? []).length === 0 && !(p.completedBookings ?? 0) && !(p.reviewCount ?? 0);
}

/** La fila que queda: la primera (la que edita Perfil), salvo que esté vacía y otra no. */
export function filaQueQueda(filas: Fila[]): Fila {
  const orden = [...filas].sort((a, b) => a._creationTime - b._creationTime);
  if (!filaVacia(orden[0])) return orden[0];
  const conAlgo = orden.filter((p) => !filaVacia(p));
  if (!conAlgo.length) return orden[0];
  return conAlgo.sort((a, b) => largoBio(b) - largoBio(a) || (b.galleryUrls ?? []).length - (a.galleryUrls ?? []).length || (b.updatedAt ?? 0) - (a.updatedAt ?? 0))[0];
}

async function duplicados(ctx: any): Promise<Map<string, Fila[]>> {
  const todas: Fila[] = await ctx.db.query("sitterProfiles").collect();
  const por = new Map<string, Fila[]>();
  for (const p of todas) {
    const k = String(p.userId);
    if (!por.has(k)) por.set(k, []);
    por.get(k)!.push(p);
  }
  for (const [k, filas] of [...por]) if (filas.length < 2) por.delete(k);
  return por;
}

function plan(filas: Fila[]) {
  const queda = filaQueQueda(filas);
  const sobran = filas.filter((p) => p._id !== queda._id);
  return {
    queda: String(queda._id),
    borrar: sobran.filter(filaVacia).map((p) => String(p._id)),
    revisarAMano: sobran.filter((p) => !filaVacia(p)).map((p) => String(p._id)),
  };
}

export const revisar = internalQuery({
  args: {},
  handler: async (ctx) => {
    const por = await duplicados(ctx);
    return [...por].map(([userId, filas]) => ({ userId, filas: filas.length, ...plan(filas) }));
  },
});

export const unificar = internalMutation({
  args: { aplicar: v.boolean(), userId: v.optional(v.id("users")) },
  handler: async (ctx, args) => {
    const por = await duplicados(ctx);
    const resultado: { userId: string; queda: string; borradas: string[]; revisarAMano: string[] }[] = [];
    for (const [userId, filas] of por) {
      if (args.userId && String(args.userId) !== userId) continue;
      const p = plan(filas);
      if (args.aplicar) {
        for (const id of p.borrar) await ctx.db.delete(id as any);
        await refrescarExplorar(ctx, filas[0].userId);
      }
      resultado.push({ userId, queda: p.queda, borradas: p.borrar, revisarAMano: p.revisarAMano });
    }
    return {
      aplicado: args.aplicar,
      cuentas: resultado.length,
      filasBorradas: resultado.reduce((n, r) => n + r.borradas.length, 0),
      paraMirarAMano: resultado.reduce((n, r) => n + r.revisarAMano.length, 0),
      detalle: resultado,
    };
  },
});
