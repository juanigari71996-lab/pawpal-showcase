// "Compartir mi perfil" del cuidador (versión 23/11, ítem 18 · CUIDADOR-7): la primera reserva casi siempre viene de
// su propia gente, y hasta ahora no tenía cómo mandarles un link a su perfil.
// Con Web Share (celulares, Safari) abre el menú del sistema; donde no existe (la app de Android, la mayoría de las
// compus) muestra el link para copiar o mandar por WhatsApp. Nunca falla en silencio.
import { useState } from "react";
import { Share2, Copy, Check, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { isNative } from "@/lib/capacitor";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export const TEXTO_COMPARTIR = "Reservame por PawPal:";

/** Link público al perfil. En la app el origen es local (capacitor/localhost), así que va siempre el de la web. */
export function linkPerfilPublico(userId: string): string {
  const origen =
    !isNative && typeof window !== "undefined" && /^https?:$/.test(window.location.protocol) && !/^(localhost|capacitor)$/.test(window.location.hostname)
      ? window.location.origin
      : "https://pawpal.lat";
  return `${origen}/sitter/${userId}`;
}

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

export function CompartirPerfilBoton({
  userId,
  nombre,
  className,
  variante = "verde",
  etiqueta = "Compartir mi perfil",
}: {
  userId: string;
  nombre?: string;
  className?: string;
  variante?: "verde" | "borde" | "icono";
  etiqueta?: string;
}) {
  const [hoja, setHoja] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const url = linkPerfilPublico(userId);
  const titulo = nombre ? `${nombre.split(" ")[0]} en PawPal` : "Mi perfil en PawPal";

  const onCompartir = async () => {
    const datos = { title: titulo, text: TEXTO_COMPARTIR, url };
    if (typeof navigator.share === "function" && (!navigator.canShare || navigator.canShare(datos))) {
      try {
        await navigator.share(datos);
        return;
      } catch (e) {
        // La persona cerró el menú: no es un error
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    setCopiado(false);
    setHoja(true);
  };

  const onCopiar = async () => {
    const ok = await copiar(url);
    setCopiado(ok);
    if (ok) toast.success("Copiamos el link de tu perfil");
    else toast.error("No pudimos copiarlo. Mantené apretado el link y elegí Copiar.");
  };

  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`${TEXTO_COMPARTIR} ${url}`)}`;

  return (
    <>
      <button
        type="button"
        onClick={onCompartir}
        aria-label={variante === "icono" ? etiqueta : undefined}
        title={variante === "icono" ? etiqueta : undefined}
        className={cn(
          "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl text-sm font-bold transition-colors",
          variante === "verde" && "bg-pp-green px-4 text-white hover:bg-pp-dark",
          variante === "borde" && "border border-pp-green/40 bg-white px-4 text-pp-green hover:bg-pp-mint/40",
          variante === "icono" && "min-w-11 rounded-full bg-white/90 text-pp-text shadow-sm hover:bg-white",
          className
        )}
      >
        <Share2 className="h-4 w-4" aria-hidden />
        {variante !== "icono" && etiqueta}
      </button>

      <Dialog open={hoja} onOpenChange={setHoja}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Compartí tu perfil</DialogTitle>
            <DialogDescription>Mandáselo a tus clientes y vecinos: desde ese link te ven y te reservan por PawPal.</DialogDescription>
          </DialogHeader>
          <input
            readOnly
            value={url}
            onFocus={(e) => e.currentTarget.select()}
            aria-label="Link a tu perfil"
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
