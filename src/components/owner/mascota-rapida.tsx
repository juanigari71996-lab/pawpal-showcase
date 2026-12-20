import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/api";
import type { Id } from "@convex/dataModel";
import { toast } from "sonner";
import { PawPrint, X } from "lucide-react";
import { useCurrentUser } from "@/hooks/use-current-user";
import { abrirSelectorBarrioPara } from "@/components/shared/pedir-ubicacion";
import { primerNombre } from "@/lib/pendiente";
import { cn } from "@/lib/utils";

/**
 * Cargar la mascota en dos toques (08/12, hilo "Lograr que los dueños carguen su mascota"): de 137 dueños solo 5
 * tenían mascota. Los que entran con Google o Apple nunca veían el paso de la mascota y Explorar no la nombraba.
 * Solo nombre + perro/gato (y tamaño si es perro, ya elegido "mediano"); el resto se completa en "Mis mascotas".
 * C: tarjeta arriba de Explorar. B: la misma tarjeta pregunta "¿Buscás cuidador o sos cuidador?" a quien entró con
 * Google/Apple y todavía no eligió. D: en el chat con un cuidador, "¿Para quién es?".
 */

type Tipo = "dog" | "cat" | "other";
type Tamano = "small" | "medium" | "large";

const TIPOS: { v: Tipo; label: string }[] = [
  { v: "dog", label: "🐶 Perro" },
  { v: "cat", label: "🐱 Gato" },
  { v: "other", label: "Otra" },
];
const TAMANOS: { v: Tamano; label: string }[] = [
  { v: "small", label: "Chico" },
  { v: "medium", label: "Mediano" },
  { v: "large", label: "Grande" },
];

const DIAS_OCULTA = 3;
const claveCerrada = (donde: string, userId: string) => `pawpal_mascota_rapida_${donde}_${userId}`;
function estaCerrada(donde: string, userId: string): boolean {
  try {
    const t = Number(localStorage.getItem(claveCerrada(donde, userId)) ?? 0);
    return t > 0 && Date.now() - t < DIAS_OCULTA * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}
function cerrar(donde: string, userId: string) {
  try { localStorage.setItem(claveCerrada(donde, userId), String(Date.now())); } catch {}
}

/** Dueño con sesión, en modo cliente, sin mascotas: devuelve true. Mientras carga o si no corresponde, false. */
export function useSinMascota({ sinCuidadores = false } = {}): { sinMascota: boolean; userId: Id<"users"> | null; user: any } {
  const { user, isOwner, isSitter, activeMode } = useCurrentUser();
  const userId = ((user as any)?._id ?? null) as Id<"users"> | null;
  // En Explorar no se la mostramos a los cuidadores que miran en modo cliente (son 78 de los 152 "dueños")
  const aplica = !!userId && isOwner && activeMode === "owner" && !(sinCuidadores && isSitter);
  const mascotas = useQuery(api.pets.getPetsByOwner, aplica && userId ? { ownerId: userId } : "skip");
  const activas = (mascotas ?? []).filter((p: any) => p?.isActive !== false);
  return { sinMascota: aplica && mascotas !== undefined && activas.length === 0, userId, user };
}

/** El formulario corto. Llama a onListo con el nombre cuando la mascota quedó guardada. */
export function MascotaRapida({
  userId,
  user,
  onListo,
  boton = "Guardar",
  compacto = false,
}: {
  userId: Id<"users">;
  user: any;
  onListo?: (nombre: string) => void;
  boton?: string;
  compacto?: boolean;
}) {
  const createPet = useMutation(api.pets.createPet);
  const dismissRole = useMutation(api.authFunctions.dismissRoleConfirmation);
  const [nombre, setNombre] = useState("");
  const [tipo, setTipo] = useState<Tipo | null>(null);
  const [tamano, setTamano] = useState<Tamano>("medium");
  const [guardando, setGuardando] = useState(false);

  const nombreOk = nombre.trim().length > 0;
  const listo = nombreOk && !!tipo && !guardando;

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    if (!listo || !tipo) return;
    const n = nombre.trim().slice(0, 40);
    setGuardando(true);
    try {
      // Gatos y otras: el servidor pide un tamaño; "chico" es lo que el cuidador espera ver
      await createPet({ ownerId: userId, name: n, type: tipo, size: tipo === "dog" ? tamano : "small" });
      // Quien entró con Google/Apple y carga una mascota busca cuidador: ya no hace falta preguntarle
      if (user?.needsRoleConfirmation) dismissRole().catch(() => {});
      toast.success(`¡Listo! ${n} ya está en tu perfil`);
      onListo?.(n);
      // Igual que en "Mis mascotas": sin barrio no podemos recomendar cuidadores cerca
      const sinZona = user?.latitude == null || user?.longitude == null;
      if (sinZona) {
        window.setTimeout(() => abrirSelectorBarrioPara({
          titulo: `¿En qué barrio vive ${n}?`,
          texto: "Así te recomendamos cuidadores de tu zona. Guardamos solo el barrio.",
        }), 400);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No pudimos guardar a tu mascota. Probá de nuevo.");
    } finally {
      setGuardando(false);
    }
  };

  const chip = (activo: boolean) =>
    cn(
      "flex h-10 items-center rounded-full border px-4 text-[13px] font-bold transition-colors",
      activo ? "border-pp-text bg-pp-text text-white" : "border-pp-border bg-white text-pp-text hover:border-pp-text/40",
    );

  return (
    <form onSubmit={guardar} className={cn("flex flex-col", compacto ? "gap-2.5" : "gap-3")} data-qa="mascota-rapida">
      <input
        type="text"
        value={nombre}
        onChange={(e) => setNombre(e.target.value)}
        placeholder="¿Cómo se llama?"
        aria-label="Nombre de tu mascota"
        maxLength={40}
        autoComplete="off"
        className="h-11 w-full rounded-xl border border-pp-border bg-white px-4 text-base text-pp-text placeholder:text-pp-muted focus:border-pp-green focus:outline-none"
      />
      <div className="flex flex-wrap gap-2" role="group" aria-label="Tipo de mascota">
        {TIPOS.map((t) => (
          <button key={t.v} type="button" className={chip(tipo === t.v)} aria-pressed={tipo === t.v} onClick={() => setTipo(t.v)}>
            {t.label}
          </button>
        ))}
      </div>
      {tipo === "dog" && (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Tamaño">
          <span className="text-[13px] text-pp-muted">Tamaño:</span>
          {TAMANOS.map((t) => (
            <button key={t.v} type="button" className={chip(tamano === t.v)} aria-pressed={tamano === t.v} onClick={() => setTamano(t.v)}>
              {t.label}
            </button>
          ))}
        </div>
      )}
      <button
        type="submit"
        disabled={!listo}
        className="inline-flex h-11 items-center justify-center rounded-full bg-pp-green px-6 text-sm font-bold text-white transition-opacity disabled:opacity-40 active:scale-[0.99]"
      >
        {guardando ? "Guardando..." : boton}
      </button>
    </form>
  );
}

/** C (+B): tarjeta arriba de Explorar para dueños sin mascota. Con "Ahora no" se esconde 3 días. */
export function TarjetaMascotaExplorar() {
  const { sinMascota, userId, user } = useSinMascota({ sinCuidadores: true });
  const [oculta, setOculta] = useState(false);
  const [guardada, setGuardada] = useState<string | null>(null);
  if (!userId) return null;
  if (guardada) {
    return (
      <div className="flex items-center gap-3 rounded-[20px] border border-pp-green/30 bg-pp-mint/30 p-4" data-qa="mascota-explorar-lista">
        <PawPrint className="h-5 w-5 shrink-0 text-pp-green" />
        <p className="text-sm text-pp-text">
          ¡{guardada} ya está! Escribile a un cuidador de acá abajo.{" "}
          <Link to="/owner/pets" className="font-medium text-pp-green underline underline-offset-4">Completar su ficha</Link>
        </p>
      </div>
    );
  }
  if (!sinMascota || oculta || estaCerrada("explorar", userId)) return null;
  const sinRol = !!user?.needsRoleConfirmation;
  const nombre = primerNombre(user?.name);

  return (
    <section className="relative flex flex-col gap-3 rounded-[20px] border border-pp-border bg-white p-5" style={{ boxShadow: "0 6px 20px rgba(4,36,28,0.06)" }} data-qa="mascota-explorar">
      <button
        type="button"
        onClick={() => { cerrar("explorar", userId); setOculta(true); }}
        className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full text-pp-muted hover:text-pp-text"
        aria-label="Ahora no"
      >
        <X className="h-4 w-4" />
      </button>
      <div className="flex flex-col gap-1 pr-8">
        <h2 className="text-lg font-bold text-pp-text">
          {sinRol ? `${nombre ? `${nombre}, ¿b` : "¿B"}uscás cuidador para tu mascota?` : "¿Para quién buscás cuidador?"}
        </h2>
        <p className="text-sm text-pp-muted">
          Contanos cómo se llama y si es perro o gato. Así los cuidadores saben a quién van a cuidar.
        </p>
      </div>
      <MascotaRapida userId={userId} user={user} onListo={setGuardada} boton="Listo" />
      {sinRol && (
        <p className="text-[13px] text-pp-muted">
          ¿Sos cuidador?{" "}
          <Link to="/become-sitter" className="font-medium text-pp-green underline underline-offset-4">Ofrecé tus servicios</Link>
        </p>
      )}
    </section>
  );
}

/** D: en el chat con un cuidador, el dueño sin mascota cuenta para quién es. Se esconde 3 días con la X. */
export function ParaQuienEsChat({ otro, reserva }: { otro: { _id: string; name?: string; role?: string; esCuidador?: boolean; tienda?: unknown }; reserva: unknown }) {
  const { sinMascota, userId, user } = useSinMascota();
  const [abierto, setAbierto] = useState(false);
  const [oculta, setOculta] = useState(false);
  const [guardada, setGuardada] = useState<string | null>(null);
  const esCuidador = otro.esCuidador ?? otro.role === "sitter";
  if (!userId || otro.tienda || !esCuidador || reserva) return null;
  const nombreCuidador = primerNombre(otro.name);
  if (guardada) {
    return (
      <div className="flex items-center gap-2 border-b border-pp-border/60 bg-pp-mint/30 px-4 py-2" data-qa="para-quien-lista">
        <PawPrint className="h-4 w-4 shrink-0 text-pp-green" />
        <p className="text-[13px] leading-snug text-pp-text">
          ¡{guardada} ya está en tu perfil! Contale a {nombreCuidador || "el cuidador"} qué necesita.
        </p>
      </div>
    );
  }
  if (!sinMascota || oculta || estaCerrada("chat", userId)) return null;

  return (
    <div className="flex flex-col gap-2 border-b border-pp-border/60 bg-white px-4 py-2" data-qa="para-quien-es">
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-[13px] leading-snug text-pp-muted">
          <span className="font-bold text-pp-text">¿Para quién es?</span> Cargá a tu mascota y {nombreCuidador || "el cuidador"} sabe a quién va a cuidar.
        </p>
        {abierto ? (
          <button
            type="button"
            onClick={() => { cerrar("chat", userId); setOculta(true); }}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-pp-muted hover:text-pp-text"
            aria-label="Ahora no"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setAbierto(true)}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-pp-green px-4 text-[13px] font-bold text-white active:scale-[0.98]"
          >
            <PawPrint className="h-4 w-4" aria-hidden="true" /> Cargar
          </button>
        )}
      </div>
      {abierto && <MascotaRapida userId={userId} user={user} onListo={setGuardada} boton="Guardar" compacto />}
    </div>
  );
}
