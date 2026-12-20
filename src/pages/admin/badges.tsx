import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/api";
import { toast } from "sonner";
import { Plus, Trash2, Award, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Id } from "@convex/dataModel";

const COLORS = [
  "#006B54", "#B45309", "#059669", "#7C3AED", "#0369A1",
  "#DC2626", "#EA580C", "#4F46E5", "#0891B2", "#65A30D",
];

export default function AdminBadgesPage() {
  const badges = useQuery(api.badges.getAll);
  const sittersWithBadges = useQuery(api.badges.getAllSittersWithBadges);
  const createBadge = useMutation(api.badges.create);
  const removeBadge = useMutation(api.badges.remove);
  const seedDefaults = useMutation(api.badges.seedDefaults);
  const assignBadge = useMutation(api.badges.assign);
  const unassignBadge = useMutation(api.badges.unassign);

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("");
  const [color, setColor] = useState(COLORS[0]);
  const [creating, setCreating] = useState(false);
  const [sitterSearch, setSitterSearch] = useState("");

  const handleCreate = async () => {
    if (!name.trim()) return;
    setCreating(true);
    try {
      await createBadge({ name: name.trim(), emoji: emoji || undefined, color });
      toast.success(`Badge "${name}" creada`);
      setName(""); setEmoji(""); setShowCreate(false);
    } catch (err: any) { toast.error(err?.message ?? "Error"); }
    finally { setCreating(false); }
  };

  const handleDelete = async (id: Id<"badges">, n: string) => {
    if (!confirm(`Eliminar "${n}"? Se quitará de todos los cuidadores.`)) return;
    try { await removeBadge({ badgeId: id }); toast.success("Eliminada"); }
    catch (err: any) { toast.error(err?.message ?? "Error"); }
  };

  const handleToggle = async (sitterId: Id<"users">, badgeId: Id<"badges">, isAssigned: boolean) => {
    try {
      if (isAssigned) {
        await unassignBadge({ sitterId, badgeId });
      } else {
        await assignBadge({ sitterId, badgeId });
      }
    } catch (err: any) { toast.error(err?.message ?? "Error"); }
  };

  const filteredSitters = (sittersWithBadges ?? []).filter((s) => {
    if (!sitterSearch) return true;
    const t = sitterSearch.toLowerCase();
    return s.name?.toLowerCase().includes(t) || s.email?.toLowerCase().includes(t);
  });

  return (
    <div className="p-4 md:p-8 max-w-5xl mx-auto space-y-10">
      <div>
        <h1 className="text-2xl font-medium tracking-tight text-pp-text">Badges</h1>
        <p className="text-sm text-pp-muted mt-1">Catálogo y asignaciones</p>
      </div>

      {/* ═══ CATALOGUE ═══ */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-medium text-pp-text">Catálogo</h2>
          <div className="flex gap-2">
            {badges && badges.length === 0 && (
              <Button variant="outline" size="sm" className="rounded-full text-xs" onClick={async () => {
                try { const r = await seedDefaults(); toast.success(`${(r as any).seeded ?? 0} badges creadas`); }
                catch (err: any) { toast.error(err?.message ?? "Error"); }
              }}>Cargar predeterminadas</Button>
            )}
            <Button size="sm" className="rounded-full bg-pp-green hover:bg-pp-dark text-white text-xs" onClick={() => setShowCreate(!showCreate)}>
              <Plus className="h-3.5 w-3.5 mr-1" />Nueva
            </Button>
          </div>
        </div>

        {showCreate && (
          <div className="border border-pp-border rounded-2xl p-5 mb-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <Label className="text-xs text-pp-muted">Nombre *</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej: Destacado" className="mt-1 rounded-xl border-pp-border" />
              </div>
              <div>
                <Label className="text-xs text-pp-muted">Emoji</Label>
                <Input value={emoji} onChange={(e) => setEmoji(e.target.value)} placeholder="Ej: ⭐" className="mt-1 rounded-xl border-pp-border" maxLength={4} />
              </div>
              <div>
                <Label className="text-xs text-pp-muted">Color</Label>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {COLORS.map((c) => (
                    <button key={c} type="button" onClick={() => setColor(c)}
                      className="w-6 h-6 rounded-full border-2 transition-transform"
                      style={{ background: c, borderColor: color === c ? "var(--pw-ink)" : "transparent", transform: color === c ? "scale(1.2)" : "scale(1)" }}
                    />
                  ))}
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between">
              {name.trim() ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-full text-white" style={{ background: color }}>
                  {emoji && <span>{emoji}</span>}{name}
                </span>
              ) : <span />}
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" className="rounded-full text-xs" onClick={() => setShowCreate(false)}>Cancelar</Button>
                <Button size="sm" className="rounded-full bg-pp-green hover:bg-pp-dark text-white text-xs" onClick={handleCreate} disabled={creating || !name.trim()}>
                  {creating ? "Creando..." : "Crear"}
                </Button>
              </div>
            </div>
          </div>
        )}

        {!badges ? <p className="text-sm text-pp-muted">Cargando...</p> : badges.length === 0 ? (
          <div className="border-2 border-dashed border-pp-border rounded-2xl p-10 text-center">
            <Award className="h-8 w-8 text-pp-muted mx-auto mb-2" />
            <p className="text-sm text-pp-muted">No hay badges. Creá una o cargá las predeterminadas.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {badges.map((b) => (
              <div key={b._id} className="flex items-center justify-between border border-pp-border rounded-xl px-4 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-full text-white shrink-0" style={{ background: b.color }}>
                    {b.emoji && <span>{b.emoji}</span>}{b.name}
                  </span>
                  <span className="text-[10px] text-pp-muted">{(b as any).assignedCount ?? 0}</span>
                </div>
                {!b.isDefault && (
                  <Button variant="ghost" size="sm" className="text-rose-500 hover:bg-rose-50 rounded-full h-7 w-7 p-0" onClick={() => handleDelete(b._id, b.name)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ═══ SITTER LIST WITH INLINE BADGE ASSIGNMENT ═══ */}
      <section>
        <h2 className="text-base font-medium text-pp-text mb-4">Cuidadores</h2>

        <div className="relative mb-4">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-pp-muted" />
          <Input value={sitterSearch} onChange={(e) => setSitterSearch(e.target.value)} placeholder="Buscar por nombre o email..." className="pl-9 rounded-xl border-pp-border" />
        </div>

        {!sittersWithBadges ? <p className="text-sm text-pp-muted">Cargando...</p> : (
          <div className="space-y-2">
            {filteredSitters.length === 0 && <p className="text-sm text-pp-muted text-center py-6">Sin resultados</p>}
            {filteredSitters.map((sitter) => {
              const sitterBadgeIds = new Set(sitter.badges?.map((b: any) => b._id as string) ?? []);
              return (
                <div key={sitter._id} className="border border-pp-border rounded-xl p-4">
                  <div className="flex items-center gap-3 mb-3">
                    {sitter.avatarUrl ? (
                      <img src={sitter.avatarUrl} alt="" className="h-9 w-9 rounded-full object-cover shrink-0" />
                    ) : (
                      <div className="h-9 w-9 rounded-full bg-pp-bg flex items-center justify-center text-xs font-medium text-pp-muted shrink-0">
                        {(sitter.name ?? "?")[0]}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-pp-text truncate">{sitter.name}</p>
                      <p className="text-xs text-pp-muted truncate">{sitter.email}{sitter.city ? ` — ${sitter.city}` : ""}</p>
                    </div>
                    {/* Current badges */}
                    <div className="flex flex-wrap gap-1 shrink-0">
                      {sitter.badges?.map((b: any) => (
                        <span key={b._id} className="inline-flex items-center gap-0.5 text-[9px] font-medium px-1.5 py-0.5 rounded-full text-white" style={{ background: b.color }}>
                          {b.emoji && <span>{b.emoji}</span>}{b.name}
                        </span>
                      ))}
                    </div>
                  </div>
                  {/* Badge toggles */}
                  {badges && badges.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {badges.map((badge) => {
                        const isAssigned = sitterBadgeIds.has(badge._id as string);
                        return (
                          <button
                            key={badge._id}
                            type="button"
                            onClick={() => handleToggle(sitter._id, badge._id, isAssigned)}
                            className={`inline-flex items-center gap-0.5 text-[10px] font-medium px-2 py-1 rounded-full border transition-colors ${
                              isAssigned
                                ? "text-white border-transparent"
                                : "text-pp-muted border-pp-border bg-white hover:border-pp-green/40"
                            }`}
                            style={isAssigned ? { background: badge.color, borderColor: badge.color } : {}}
                          >
                            {badge.emoji && <span>{badge.emoji}</span>}
                            {badge.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
