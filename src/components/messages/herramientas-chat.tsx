/**
 * Filas E y F (23/11): herramientas del chat de una reserva.
 * - "Mandar reporte" (solo el cuidador, cuando el servicio empezó o terminó): foto opcional, cuánto duró y lo importante.
 * - "Armar acuerdo" (los dos, antes o durante el servicio): horarios, llaves, emergencias y qué pasa si se cancela.
 *   El otro lo acepta desde acá. Los dos quedan como mensajes del chat.
 * Qué se muestra lo decide el servidor (convex/chatHerramientas.ts): si no hay reserva entre los dos, no se ve nada.
 */
import { useLayoutEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { api } from "@convex/api";
import { Id } from "@convex/dataModel";
import { toast } from "sonner";
import { Check, ClipboardList, Handshake, ImagePlus, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const MAX_FOTO = 10 * 1024 * 1024;
const DURACIONES = ["30 min", "1 h", "1 h 30", "2 h", "Todo el día"];

function mensaje(e: unknown, def: string) {
  // Los mensajes para la persona vienen como ConvexError (un Error común llega como "Server Error")
  if (e instanceof ConvexError) return typeof e.data === "string" ? e.data : def;
  return def;
}

/** Achica fotos grandes del celular antes de subirlas (lado mayor 1600 px, JPEG). Si algo falla, sube la original. */
async function achicar(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
  try {
    const bmp = await createImageBitmap(file);
    const escala = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    if (escala === 1 && file.size < 1.5 * 1024 * 1024) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * escala);
    canvas.height = Math.round(bmp.height * escala);
    canvas.getContext("2d")?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    return blob ?? file;
  } catch {
    return file;
  }
}

export function HerramientasChat({
  conversationId,
  nombre,
  alCambiarAlto,
}: {
  conversationId: Id<"conversations">;
  nombre: string;
  /** La charla de arriba se achica cuando esto aparece o crece: chat.tsx vuelve a mostrar el último mensaje */
  alCambiarAlto?: () => void;
}) {
  const estado = useQuery(api.chatHerramientas.estado, { conversationId });
  const aceptar = useMutation(api.chatHerramientas.aceptarAcuerdo);
  const [abierto, setAbierto] = useState<null | "reporte" | "acuerdo">(null);
  const [aceptando, setAceptando] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const avisar = useRef(alCambiarAlto);
  avisar.current = alCambiarAlto;
  const visible = !!estado && !!(estado.reporte || estado.acuerdo);

  useLayoutEffect(() => {
    avisar.current?.();
    const el = raiz.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let alto = el.offsetHeight;
    const ro = new ResizeObserver(() => {
      if (el.offsetHeight === alto) return;
      alto = el.offsetHeight;
      avisar.current?.();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [visible]);

  if (!estado || !visible) return null;
  const { reporte, acuerdo } = estado;
  const ultimo = acuerdo?.ultimo ?? null;
  const paraAceptar = ultimo && ultimo.estado === "propuesto" && !ultimo.soyAutor ? ultimo : null;
  const primerNombre = nombre.split(" ")[0] || nombre;

  const onAceptar = async () => {
    if (!paraAceptar) return;
    setAceptando(true);
    try {
      await aceptar({ acuerdoId: paraAceptar._id });
      toast.success("Aceptaste el acuerdo. Queda en el chat.");
    } catch (e) {
      toast.error(mensaje(e, "No se pudo aceptar el acuerdo. Probá de nuevo."));
    } finally {
      setAceptando(false);
    }
  };

  return (
    <div ref={raiz} className="border-t border-pp-border bg-white px-3 py-2 space-y-2" data-qa="herramientas-chat">
      {paraAceptar && acuerdo && (
        <div className="rounded-xl bg-pp-mint/60 px-3 py-2.5 flex items-center gap-3" data-qa="acuerdo-para-aceptar">
          <Handshake className="h-5 w-5 text-pp-green shrink-0" />
          <p className="text-sm text-pp-text flex-1 min-w-0">
            {paraAceptar.autor} te propone un acuerdo para el {acuerdo.fecha}. Leelo arriba.
          </p>
          <Button
            size="sm"
            className="bg-pp-green hover:bg-pp-dark text-white h-11 shrink-0"
            onClick={onAceptar}
            disabled={aceptando}
          >
            {aceptando ? <Loader2 className="h-4 w-4 animate-spin" /> : "Aceptar"}
          </Button>
        </div>
      )}

      <div className="flex items-center gap-2 overflow-x-auto">
        {reporte && (
          <Button
            variant="outline"
            className="h-11 has-[>svg]:px-2.5 rounded-full border-pp-border text-pp-text shrink-0"
            onClick={() => setAbierto("reporte")}
            data-qa="abrir-reporte"
          >
            <ClipboardList className="h-4 w-4 mr-1.5 text-pp-green" />
            Mandar reporte
          </Button>
        )}
        {acuerdo && (
          <Button
            variant="outline"
            className="h-11 has-[>svg]:px-2.5 rounded-full border-pp-border text-pp-text shrink-0"
            onClick={() => setAbierto("acuerdo")}
            data-qa="abrir-acuerdo"
          >
            <Handshake className="h-4 w-4 mr-1.5 text-pp-green" />
            {ultimo ? "Cambiar acuerdo" : "Armar acuerdo"}
          </Button>
        )}
      </div>
      {/* El estado va en su propia línea: al lado de los dos botones no entraba a 360/412 px */}
      {ultimo?.estado === "aceptado" && (
        <p className="text-xs text-pp-green flex items-center gap-1 px-1" data-qa="acuerdo-estado">
          <Check className="h-3.5 w-3.5" /> Acuerdo aceptado
        </p>
      )}
      {ultimo?.estado === "propuesto" && ultimo.soyAutor && (
        <p className="text-xs text-muted-foreground px-1" data-qa="acuerdo-estado">Falta que {primerNombre} lo acepte</p>
      )}

      {reporte && (
        <FormReporte
          abierto={abierto === "reporte"}
          cerrar={() => setAbierto(null)}
          conversationId={conversationId}
          bookingId={reporte.bookingId}
          titulo={`${reporte.servicio} · ${reporte.fecha}`}
          nombre={primerNombre}
        />
      )}
      {acuerdo && (
        <FormAcuerdo
          abierto={abierto === "acuerdo"}
          cerrar={() => setAbierto(null)}
          conversationId={conversationId}
          bookingId={acuerdo.bookingId}
          titulo={`${acuerdo.servicio} · ${acuerdo.fecha}`}
          nombre={primerNombre}
        />
      )}
    </div>
  );
}

function Hoja({
  abierto,
  cerrar,
  titulo,
  bajada,
  children,
}: {
  abierto: boolean;
  cerrar: () => void;
  titulo: string;
  bajada: string;
  children: React.ReactNode;
}) {
  return (
    <Sheet open={abierto} onOpenChange={(o) => !o && cerrar()}>
      <SheetContent side="bottom" className="rounded-t-2xl max-h-[90dvh] overflow-y-auto gap-0 pb-[env(safe-area-inset-bottom)]">
        <SheetHeader className="pr-12">
          <SheetTitle className="text-lg font-medium text-pp-text">{titulo}</SheetTitle>
          <SheetDescription>{bajada}</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-4 space-y-4">{children}</div>
      </SheetContent>
    </Sheet>
  );
}

function FormReporte({
  abierto,
  cerrar,
  conversationId,
  bookingId,
  titulo,
  nombre,
}: {
  abierto: boolean;
  cerrar: () => void;
  conversationId: Id<"conversations">;
  bookingId: Id<"bookings">;
  titulo: string;
  nombre: string;
}) {
  const subirUrl = useMutation(api.files.generateUploadUrl);
  const enviar = useMutation(api.chatHerramientas.enviarReporte);
  const [foto, setFoto] = useState<File | null>(null);
  const [vista, setVista] = useState<string | null>(null);
  const [duracion, setDuracion] = useState("");
  const [importante, setImportante] = useState("");
  const [enviando, setEnviando] = useState(false);

  const elegirFoto = (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) return toast.error("La foto tiene que ser una imagen (JPG, PNG, WEBP o HEIC)");
    if (f.size > MAX_FOTO) return toast.error("La foto es muy pesada (máximo 10 MB)");
    if (vista) URL.revokeObjectURL(vista);
    setFoto(f);
    setVista(URL.createObjectURL(f));
  };
  const sacarFoto = () => {
    if (vista) URL.revokeObjectURL(vista);
    setFoto(null);
    setVista(null);
  };

  const onEnviar = async () => {
    if (!duracion.trim()) return toast.error("Contá cuánto duró");
    if (!importante.trim()) return toast.error("Contá lo importante del servicio");
    setEnviando(true);
    try {
      let fotoId: Id<"_storage"> | undefined;
      if (foto) {
        const cuerpo = await achicar(foto);
        const url = await subirUrl();
        const r = await fetch(url, { method: "POST", headers: { "Content-Type": cuerpo.type || foto.type }, body: cuerpo });
        if (!r.ok) throw new Error("subida");
        fotoId = (await r.json()).storageId;
      }
      const res = await enviar({ conversationId, bookingId, fotoId, duracion, loImportante: importante });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Le mandaste el reporte a ${nombre}`);
      sacarFoto();
      setDuracion("");
      setImportante("");
      cerrar();
    } catch (e) {
      toast.error(mensaje(e, "No se pudo mandar el reporte. Revisá la conexión y probá de nuevo."));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Hoja abierto={abierto} cerrar={cerrar} titulo="Mandar reporte" bajada={`${titulo}. Le llega a ${nombre} como mensaje.`}>
      <div className="space-y-2">
        <p className="text-sm font-medium">Foto (opcional)</p>
        {vista ? (
          <div className="relative w-28 h-28">
            <img src={vista} alt="Foto del reporte" className="w-28 h-28 rounded-xl object-cover" />
            <button
              type="button"
              onClick={sacarFoto}
              className="absolute -top-2 -right-2 h-8 w-8 rounded-full bg-white shadow flex items-center justify-center"
              aria-label="Sacar la foto"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <label className="flex items-center gap-2 h-11 px-4 rounded-xl border border-dashed border-pp-border text-sm text-pp-text cursor-pointer w-fit">
            <ImagePlus className="h-4 w-4 text-pp-green" />
            Agregar una foto
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                elegirFoto(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        )}
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">¿Cuánto duró?</p>
        <div className="flex flex-wrap gap-2">
          {DURACIONES.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDuracion(d)}
              className={cn(
                "h-11 px-4 rounded-full border text-sm",
                duracion === d ? "border-pp-green bg-pp-mint text-pp-green font-medium" : "border-pp-border text-pp-text"
              )}
            >
              {d}
            </button>
          ))}
        </div>
        <Input
          value={duracion}
          onChange={(e) => setDuracion(e.target.value)}
          placeholder="O escribilo: 45 min, de 9 a 12..."
          maxLength={40}
          className="h-11"
        />
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">Lo importante</p>
        <Textarea
          value={importante}
          onChange={(e) => setImportante(e.target.value)}
          placeholder="Cómo estuvo, si comió, si hizo sus necesidades, algo que tenga que saber..."
          maxLength={500}
          className="min-h-[96px] resize-none"
        />
      </div>

      <Button className="w-full h-12 bg-pp-green hover:bg-pp-dark text-white" onClick={onEnviar} disabled={enviando}>
        {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : `Mandar a ${nombre}`}
      </Button>
    </Hoja>
  );
}

const PUNTOS = [
  { k: "horarios", label: "Horarios", ph: "Paseos de 8 a 9 y de 19 a 20; comida a las 8 y a las 20" },
  { k: "llaves", label: "Llaves", ph: "Las dejo en portería el viernes; las devolvés el lunes" },
  { k: "emergencias", label: "Emergencias", ph: "Veterinaria de confianza, a quién llamar si no contesto" },
  { k: "cancelacion", label: "Si se cancela", ph: "Avisamos con 24 h; qué pasa con lo que ya se pagó" },
] as const;

function FormAcuerdo({
  abierto,
  cerrar,
  conversationId,
  bookingId,
  titulo,
  nombre,
}: {
  abierto: boolean;
  cerrar: () => void;
  conversationId: Id<"conversations">;
  bookingId: Id<"bookings">;
  titulo: string;
  nombre: string;
}) {
  const enviar = useMutation(api.chatHerramientas.enviarAcuerdo);
  const [campos, setCampos] = useState({ horarios: "", llaves: "", emergencias: "", cancelacion: "" });
  const [enviando, setEnviando] = useState(false);

  const onEnviar = async () => {
    if (!Object.values(campos).some((x) => x.trim())) return toast.error("Completá al menos un punto del acuerdo");
    setEnviando(true);
    try {
      await enviar({ conversationId, bookingId, ...campos });
      toast.success(`Le mandaste el acuerdo a ${nombre}. Falta que lo acepte.`);
      setCampos({ horarios: "", llaves: "", emergencias: "", cancelacion: "" });
      cerrar();
    } catch (e) {
      toast.error(mensaje(e, "No se pudo mandar el acuerdo. Revisá la conexión y probá de nuevo."));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Hoja
      abierto={abierto}
      cerrar={cerrar}
      titulo="Armar acuerdo"
      bajada={`${titulo}. Completá lo que quieran dejar claro; ${nombre} lo acepta desde el chat.`}
    >
      {PUNTOS.map((p) => (
        <div key={p.k} className="space-y-1.5">
          <p className="text-sm font-medium">{p.label}</p>
          <Textarea
            value={campos[p.k]}
            onChange={(e) => setCampos((c) => ({ ...c, [p.k]: e.target.value }))}
            placeholder={p.ph}
            maxLength={300}
            className="min-h-[64px] resize-none"
          />
        </div>
      ))}
      <Button className="w-full h-12 bg-pp-green hover:bg-pp-dark text-white" onClick={onEnviar} disabled={enviando}>
        {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : `Mandar a ${nombre}`}
      </Button>
    </Hoja>
  );
}
