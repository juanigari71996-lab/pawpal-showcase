// Compartir la página de una mascota de "La mascota del verano". Igual que "Compartir mi perfil" del cuidador: con Web
// Share abre el menú del sistema; donde no existe (la app de Android, la mayoría de las compus) muestra el link para
// copiar o mandar por WhatsApp. Nunca falla en silencio.
import { useState } from "react";
import { Share2, Copy, Check, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { linkMascota, NOMBRE_CONCURSO, TEXTOS } from "@/lib/mascota-verano";

async function copiar(texto: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {
    /* sigue con el plan B */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = texto;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function CompartirMascota({
  id,
  nombre,
  className,
  variante = "verde",
  etiqueta = "Compartir su página",
}: {
  id: string;
  nombre: string;
  className?: string;
  variante?: "verde" | "borde";
  etiqueta?: string;
}) {
  const [hoja, setHoja] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const url = linkMascota(id);
  const texto = TEXTOS.compartir(nombre);

  const onCompartir = async () => {
    const datos = { title: `${nombre} en ${NOMBRE_CONCURSO}`, text: texto, url };
    if (typeof navigator.share === "function" && (!navigator.canShare || navigator.canShare(datos))) {
      try {
        await navigator.share(datos);
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    setCopiado(false);
    setHoja(true);
  };

  const onCopiar = async () => {
    const ok = await copiar(url);
    setCopiado(ok);
    if (ok) toast.success("Copiamos el link");
    else toast.error("No pudimos copiarlo. Mantené apretado el link y elegí Copiar.");
  };

  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`${texto} ${url}`)}`;

  return (
    <>
      <button
        type="button"
        onClick={onCompartir}
        className={cn(
          "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-colors",
          variante === "verde" && "bg-pp-green text-white hover:bg-pp-dark",
          variante === "borde" && "border border-pp-green/40 bg-white text-pp-green hover:bg-pp-mint/40",
          className
        )}
      >
        <Share2 className="h-4 w-4" aria-hidden />
        {etiqueta}
      </button>

      <Dialog open={hoja} onOpenChange={setHoja}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Compartí la página de {nombre}</DialogTitle>
            <DialogDescription>Mandala por WhatsApp o pegala en tus historias: cada persona que vota suma.</DialogDescription>
          </DialogHeader>
          <input
            readOnly
            value={url}
            onFocus={(e) => e.currentTarget.select()}
            aria-label={`Link a la página de ${nombre}`}
            className="h-12 w-full rounded-xl border border-pp-border bg-pp-bg px-3 text-[15px] text-pp-text"
          />
          <div className="grid gap-2">
            <button type="button" onClick={onCopiar} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-pp-green text-sm font-bold text-white hover:bg-pp-dark">
              {copiado ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copiado ? "Link copiado" : "Copiar link"}
            </button>
            <a
              href={whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-pp-border text-sm font-bold text-pp-text hover:bg-pp-bg"
            >
              <MessageCircle className="h-4 w-4" /> Mandar por WhatsApp
            </a>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
