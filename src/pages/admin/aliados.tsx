import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/api";
import type { Id } from "@convex/dataModel";
import { toast } from "sonner";
import { ExternalLink, Loader2, Plus, Send, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { cn } from "@/lib/utils";

// Aliados PawPal en el admin: la mayoría los crea solo el bot de IG (convex/aliados.ts). Acá Growth los revisa,
// corrige datos, sube el banner o la historia, los apaga, marca el kit entregado y fuerza el aviso con el link.

const RUBROS = ["veterinaria", "pet shop", "peluquería", "guardería", "otro"];

type Form = {
  id?: Id<"aliados">;
  nombre: string;
  rubro: string;
  barrio: string;
  direccion: string;
  ciudad: string;
  instagram: string;
  whatsapp: string;
  imagenId?: Id<"_storage">;
  historiaId?: Id<"_storage">;
};

const VACIO: Form = { nombre: "", rubro: "pet shop", barrio: "", direccion: "", ciudad: "Buenos Aires", instagram: "", whatsapp: "" };

function Chip({ ok, children, alerta }: { ok: boolean; children: React.ReactNode; alerta?: boolean }) {
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-[11px] font-semibold",
        ok ? "bg-pp-mint text-pp-green" : alerta ? "bg-amber-100 text-amber-800" : "bg-pp-bg text-pp-muted"
      )}
    >
      {children}
    </span>
  );
}

function SubirImagen({ label, valor, onListo }: { label: string; valor?: string | null; onListo: (id: Id<"_storage">) => void }) {
  const pedirUrl = useMutation(api.aliados.urlParaSubirImagen);
  const [subiendo, setSubiendo] = useState(false);
  const subir = async (file: File) => {
    setSubiendo(true);
    try {
      const url = await pedirUrl();
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": file.type }, body: file });
      if (!res.ok) throw new Error("No se pudo subir la imagen");
      const { storageId } = await res.json();
      onListo(storageId);
      toast.success(`${label}: lista (se guarda al tocar Guardar)`);
    } catch (e: any) {
      toast.error(e?.message ?? "Error");
    } finally {
      setSubiendo(false);
    }
  };
  return (
    <div className="space-y-1">
      <Label>{label}</Label>
      <div className="flex items-center gap-2">
        <Input type="file" accept="image/*" disabled={subiendo} onChange={(e) => e.target.files?.[0] && subir(e.target.files[0])} />
        {subiendo && <Loader2 className="h-4 w-4 animate-spin" />}
      </div>
      {valor && <p className="text-xs text-pp-muted">Ya tiene una cargada; subí otra solo para cambiarla.</p>}
    </div>
  );
}

export default function AdminAliadosPage() {
  const datos = useQuery(api.aliados.listarAdmin, {});
  const guardar = useMutation(api.aliados.guardar);
  const marcar = useMutation(api.aliados.marcar);
  const mandarAviso = useMutation(api.aliados.mandarAvisoAhora);
  const [form, setForm] = useState<Form | null>(null);
  const [guardando, setGuardando] = useState(false);

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => (f ? { ...f, [k]: e.target.value } : f));

  const enviar = async () => {
    if (!form) return;
    setGuardando(true);
    try {
      await guardar({
        ...(form.id ? { id: form.id } : {}),
        nombre: form.nombre,
        rubro: form.rubro,
        barrio: form.barrio,
        direccion: form.direccion,
        ciudad: form.ciudad || undefined,
        instagram: form.instagram || undefined,
        whatsapp: form.whatsapp || undefined,
        ...(form.imagenId ? { imagenId: form.imagenId } : {}),
        ...(form.historiaId ? { historiaId: form.historiaId } : {}),
      });
      toast.success("Aliado guardado");
      setForm(null);
    } catch (e: any) {
      toast.error(String(e?.message ?? "Error").replace(/^.*Uncaught Error: /, "").split("\n")[0]);
    } finally {
      setGuardando(false);
    }
  };

  const accion = async (p: Promise<unknown>, ok: string) => {
    try {
      await p;
      toast.success(ok);
    } catch (e: any) {
      toast.error(e?.message ?? "Error");
    }
  };

  const r = datos?.resumen;
  const fecha = (ms?: number) => (ms ? new Date(ms).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "");

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-medium tracking-tight text-pp-text">Aliados</h1>
          <p className="mt-1 text-sm text-pp-muted">
            Los crea solo el bot de Instagram cuando confirman. Se ven en la app y en{" "}
            <a href="/aliados" target="_blank" className="underline">
              pawpal.lat/aliados
            </a>
            .
          </p>
        </div>
        <Button size="sm" className="rounded-full" onClick={() => setForm({ ...VACIO })}>
          <Plus className="mr-1 h-4 w-4" /> Cargar a mano
        </Button>
      </div>

      {r && (
        <div className="flex flex-wrap gap-2 text-sm">
          {[
            ["Publicados", r.publicados],
            ["Con imagen", r.conImagen],
            ["Con banner", r.conBanner],
            ["Aceptaron", r.aceptaron],
            ["Sin respuesta", r.sinRespuesta],
            ["No aceptaron", r.noAceptaron],
            ["Aviso enviado", r.avisoEnviado],
            ["Kit entregado", r.kitEntregado],
            ["Sin revisar", r.sinRevisar],
          ].map(([k, n]) => (
            <span key={k as string} className="rounded-xl border border-pp-border bg-white px-3 py-1.5">
              {k}: <b>{n as number}</b>
            </span>
          ))}
        </div>
      )}

      {form && (
        <div className="space-y-4 rounded-2xl border border-pp-border bg-white p-4 md:p-6">
          <h2 className="text-base font-medium">{form.id ? `Editar ${form.nombre}` : "Nuevo aliado"}</h2>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1">
              <Label>Nombre</Label>
              <Input value={form.nombre} onChange={set("nombre")} />
            </div>
            <div className="space-y-1">
              <Label>Rubro</Label>
              <NativeSelect value={form.rubro} onChange={set("rubro")}>
                {RUBROS.map((x) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label>Barrio</Label>
              <Input value={form.barrio} onChange={set("barrio")} />
            </div>
            <div className="space-y-1">
              <Label>Dirección</Label>
              <Input value={form.direccion} onChange={set("direccion")} placeholder="Pujol 515" />
            </div>
            <div className="space-y-1">
              <Label>Ciudad</Label>
              <Input value={form.ciudad} onChange={set("ciudad")} />
            </div>
            <div className="space-y-1">
              <Label>Instagram (usuario)</Label>
              <Input value={form.instagram} onChange={set("instagram")} placeholder="@local" />
            </div>
            <div className="space-y-1">
              <Label>WhatsApp (con código de país)</Label>
              <Input value={form.whatsapp} onChange={set("whatsapp")} placeholder="5491112345678" />
            </div>
            <SubirImagen label="Banner 1200 × 400 (o logo)" onListo={(id) => setForm((f) => (f ? { ...f, imagenId: id } : f))} />
            <SubirImagen label="Historia para que compartan" onListo={(id) => setForm((f) => (f ? { ...f, historiaId: id } : f))} />
          </div>
          <div className="flex gap-2">
            <Button onClick={enviar} disabled={guardando} className="rounded-full">
              {guardando && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
              Guardar
            </Button>
            <Button variant="outline" className="rounded-full" onClick={() => setForm(null)}>
              Cancelar
            </Button>
          </div>
        </div>
      )}

      {datos === undefined && <Loader2 className="h-6 w-6 animate-spin text-pp-muted" />}
      {datos?.lista.length === 0 && <p className="text-sm text-pp-muted">Todavía no hay aliados.</p>}

      <div className="space-y-3">
        {datos?.lista.map((a) => (
          <div key={a._id} className="flex flex-col gap-3 rounded-2xl border border-pp-border bg-white p-3 md:flex-row">
            <div className="relative aspect-[3/1] w-full shrink-0 overflow-hidden rounded-xl bg-pp-bg md:w-[240px]">
              {a.imagen ? (
                <img src={a.imagen} alt={a.nombre} className="absolute inset-0 h-full w-full object-contain bg-white" />
              ) : (
                <Store className="absolute inset-0 m-auto h-6 w-6 text-pp-muted" />
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold text-pp-text">{a.nombre}</p>
                <a href={`/aliados#${a.slug}`} target="_blank" className="text-pp-muted hover:text-pp-green" aria-label="Ver en /aliados">
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
              <p className="text-sm text-pp-muted">
                {[a.rubro, a.barrio, a.direccion].filter(Boolean).join(" · ") || "Sin datos"}
                {a.instagram ? ` · @${a.instagram}` : ""}
              </p>
              <div className="flex flex-wrap gap-1.5">
                <Chip ok={a.isActive}>{a.isActive ? "Publicado" : "Apagado"}</Chip>
                <Chip ok={Boolean(a.revisado)} alerta={!a.revisado}>{a.revisado ? "Revisado" : "Sin revisar"}</Chip>
                {a.consentimiento && (
                  <Chip ok={a.consentimiento === "si"} alerta={a.consentimiento === "no"}>
                    {a.consentimiento === "si" ? "Aceptó" : a.consentimiento === "no" ? "No aceptó" : "Sin respuesta"}
                  </Chip>
                )}
                <Chip ok={Boolean(a.bannerRecibido)}>{a.bannerRecibido ? "Con banner" : "Sin banner"}</Chip>
                <Chip ok={Boolean(a.avisoEnviadoEn)}>{a.avisoEnviadoEn ? `Aviso ${fecha(a.avisoEnviadoEn)}` : "Sin aviso"}</Chip>
                <Chip ok={Boolean(a.historia)}>{a.historia ? "Con historia" : "Sin historia"}</Chip>
                <Chip ok={Boolean(a.kitEntregado)}>{a.kitEntregado ? "Kit entregado" : "Kit pendiente"}</Chip>
                <span className="text-[11px] text-pp-muted">
                  Alta {a.origenAlta === "bot" ? "automática" : a.origenAlta === "pc" ? "desde la PC" : "a mano"} {fecha(a.creadoEn)}
                </span>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-full"
                  onClick={() =>
                    setForm({
                      id: a._id,
                      nombre: a.nombre,
                      rubro: a.rubro,
                      barrio: a.barrio,
                      direccion: a.direccion,
                      ciudad: a.ciudad ?? "Buenos Aires",
                      instagram: a.instagram ?? "",
                      whatsapp: a.whatsapp ?? "",
                    })
                  }
                >
                  Editar
                </Button>
                {!a.revisado && (
                  <Button size="sm" variant="outline" className="rounded-full" onClick={() => accion(marcar({ id: a._id, revisado: true }), "Marcado revisado")}>
                    Marcar revisado
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-full"
                  onClick={() => accion(marcar({ id: a._id, kitEntregado: !a.kitEntregado }), a.kitEntregado ? "Kit pendiente" : "Kit entregado")}
                >
                  {a.kitEntregado ? "Kit: pendiente" : "Kit entregado"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-full"
                  onClick={() => accion(marcar({ id: a._id, isActive: !a.isActive }), a.isActive ? "Apagado" : "Publicado")}
                >
                  {a.isActive ? "Apagar" : "Publicar"}
                </Button>
                <label className="flex items-center gap-1.5 text-xs text-pp-muted">
                  Respuesta
                  <NativeSelect
                    aria-label={`Respuesta de ${a.nombre}`}
                    className="h-8 rounded-full py-0 pl-3 pr-8 text-xs"
                    value={a.consentimiento ?? "pendiente"}
                    onChange={(e) => {
                      const c = e.target.value as "pendiente" | "si" | "no";
                      void accion(
                        marcar({ id: a._id, consentimiento: c }),
                        c === "si" ? "Marcado: aceptó" : c === "no" ? "Marcado: no aceptó (apagalo si hace falta)" : "Marcado: sin respuesta"
                      );
                    }}
                  >
                    <option value="pendiente">Sin respuesta</option>
                    <option value="si">Aceptó</option>
                    <option value="no">No aceptó</option>
                  </NativeSelect>
                </label>
                {a.igsid && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="rounded-full"
                    onClick={() => {
                      if (confirm(`¿Mandarle ya a ${a.nombre} el aviso con el link${a.historia ? " y la historia" : ""}?`)) {
                        void accion(mandarAviso({ id: a._id }), "Aviso en camino (si no sale, te llega un mail)");
                      }
                    }}
                  >
                    <Send className="mr-1 h-3.5 w-3.5" /> {a.avisoEnviadoEn ? "Reenviar aviso" : "Mandar aviso"}
                  </Button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
