import { useEffect, useRef, useState } from "react";
import { useVolver } from "@/lib/volver";
import { Lightbox } from "@/components/ui/lightbox";
import { useParams, useSearchParams } from "react-router";
import { useQuery, useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { api } from "@convex/api";
import { useCurrency } from "@/lib/currency-context";
import { toast } from "sonner";
import {
  ChevronLeft,
  BadgeCheck,
  MapPin,
  Globe,
  Instagram,
  Star,
  Clock,
  Store,
  MessageCircle,
  Phone,
  ShoppingBag,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { TiendaVitrina } from "@/components/business/tienda-vitrina";
import { useCurrentUser } from "@/hooks/use-current-user";
import { TIPOS_NEGOCIO } from "@/lib/tienda";
import { AliadoChip, useNegociosAliados } from "@/components/business/aliado-chip";

const BUSINESS_TYPE_LABELS = TIPOS_NEGOCIO;

const DAY_LABELS: Record<string, string> = {
  monday: "Lunes", tuesday: "Martes", wednesday: "Miércoles",
  thursday: "Jueves", friday: "Viernes", saturday: "Sábado", sunday: "Domingo",
};

export default function BusinessProfilePage() {
  const { businessId } = useParams<{ businessId: string }>();
  const volver = useVolver("/explorar");
  const { formatPrice } = useCurrency();
  const { user: yo } = useCurrentUser();

  const business = useQuery(
    api.businesses.getBusinessById,
    businessId ? { businessId: businessId as any } : "skip"
  );
  // Insignia "Aliado PawPal" (PM 18/11)
  const negociosAliados = useNegociosAliados();

  // ── Booking form state (hooks must be before early returns) ──
  const createBooking = useMutation(api.businessBookings.create);
  const [bookingServiceIdx, setBookingServiceIdx] = useState<number | null>(null);
  const [bookingDate, setBookingDate] = useState("");
  const [bookingTime, setBookingTime] = useState("");
  const [bookingPetName, setBookingPetName] = useState("");
  const [bookingPetType, setBookingPetType] = useState("");
  const [bookingNote, setBookingNote] = useState("");
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  // Desde la tarjeta de Explorar con un filtro (?servicio=N): ese servicio ya abierto para reservar (PM 18/11)
  const [searchParams] = useSearchParams();
  const servicioPedido = searchParams.get("servicio");
  const servicioAbierto = useRef(false);
  useEffect(() => {
    if (!business || servicioAbierto.current || servicioPedido === null) return;
    const i = Number(servicioPedido);
    if (!Number.isInteger(i) || i < 0 || i >= business.services.length) return;
    servicioAbierto.current = true;
    setBookingServiceIdx(i);
    requestAnimationFrame(() =>
      document.getElementById(`servicio-${i}`)?.scrollIntoView({ block: "center", behavior: "smooth" })
    );
  }, [business, servicioPedido]);

  const resetBookingForm = () => {
    setBookingServiceIdx(null);
    setBookingDate("");
    setBookingTime("");
    setBookingPetName("");
    setBookingPetType("");
    setBookingNote("");
  };

  const handleBookingSubmit = async (svc: any) => {
    if (!bookingDate || !bookingTime) {
      toast.error("Seleccioná fecha y hora");
      return;
    }
    if (!business) return;
    setBookingSubmitting(true);
    try {
      await createBooking({
        businessId: business._id,
        serviceName: svc.name,
        servicePrice: svc.price,
        date: bookingDate,
        time: bookingTime,
        petName: bookingPetName || undefined,
        petType: bookingPetType || undefined,
        ownerNote: bookingNote || undefined,
      });
      toast.success("Reserva enviada");
      resetBookingForm();
    } catch (err: any) {
      // ConvexError trae el motivo (servicio que ya no está, topes del día, horario); un error común sale como "Server Error"
      toast.error(err instanceof ConvexError && typeof err.data === "string" ? err.data : "No se pudo mandar la reserva. Probá de nuevo.");
    } finally {
      setBookingSubmitting(false);
    }
  };

  const inputStyle: React.CSSProperties = {
    width: "100%",
    minHeight: 44,
    padding: "10px 14px",
    fontSize: 15,
    fontFamily: "var(--pw-font)",
    color: "var(--pw-ink)",
    background: "var(--pw-bg-white)",
    border: "1px solid var(--pw-line)",
    borderRadius: 12,
    outline: "none",
    boxSizing: "border-box",
  };

  // ── Loading ──
  if (business === undefined) {
    return (
      <div style={{ background: "var(--pw-bg-white)", minHeight: "100vh" }}>
        <div style={{ background: "var(--pw-bg-dark)", height: 320 }} />
        <div style={{ maxWidth: 640, margin: "0 auto", padding: "var(--pw-s6) var(--pw-s5)" }}>
          <Skeleton className="h-6 w-48 mb-3" />
          <Skeleton className="h-4 w-full mb-2" />
          <Skeleton className="h-4 w-3/4" />
        </div>
      </div>
    );
  }

  // ── Not found ──
  if (business === null) {
    return (
      <div
        style={{
          fontFamily: "var(--pw-font)",
          background: "var(--pw-bg-white)",
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "var(--pw-s5)",
        }}
      >
        <div style={{ textAlign: "center" }}>
          <Store style={{ width: 48, height: 48, color: "var(--pw-ink-soft)", margin: "0 auto var(--pw-s4)" }} />
          <p style={{ fontSize: 24, fontWeight: 500, letterSpacing: "-0.02em", color: "var(--pw-ink)" }}>
            Negocio no encontrado
          </p>
          <button className="pw-btn pw-btn-dark" style={{ marginTop: "var(--pw-s6)" }} onClick={() => volver()}>
            Volver
          </button>
        </div>
      </div>
    );
  }

  const typeLabel = BUSINESS_TYPE_LABELS[business.businessType] ?? business.businessType;
  const handleContact = () => {
    if (business.phone) {
      const cleaned = business.phone.replace(/\D/g, "");
      const msg = encodeURIComponent(`Hola! Te escribo desde PawPal. Me interesa saber más sobre ${business.businessName}.`);
      window.open(`https://wa.me/${cleaned}?text=${msg}`, "_blank");
    }
  };

  return (
    <div
      style={{
        fontFamily: "var(--pw-font)",
        background: "var(--pw-bg-white)",
        minHeight: "100vh",
        WebkitFontSmoothing: "antialiased",
      }}
    >
      {/* ═══════ HERO — dark section, full bleed ═══════ */}
      <section
        style={{
          background: "var(--pw-bg-dark)",
          color: "var(--pw-on-dark)",
          padding: "var(--pw-s5)",
          paddingTop: "var(--pw-s6)",
          paddingBottom: "var(--pw-s10)",
          position: "relative",
        }}
      >
        {/* Back button */}
        <button
          onClick={() => volver()}
          style={{
            background: "rgba(255,255,255,0.1)",
            border: "0.5px solid rgba(255,255,255,0.2)",
            borderRadius: "var(--pw-r-pill)",
            width: 40, height: 40,
            display: "flex", alignItems: "center", justifyContent: "center",
            cursor: "pointer", color: "#fff",
            marginBottom: "var(--pw-s6)",
          }}
        >
          <ChevronLeft size={20} />
        </button>

        {/* Badges */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--pw-s2)", marginBottom: "var(--pw-s3)" }}>
          {business.isVerified && (
            <span
              style={{
                display: "inline-flex", alignItems: "center", gap: 6,
                background: "var(--pw-bg-green)", color: "var(--pw-cream)",
                fontSize: 11, fontWeight: 600, padding: "5px 12px",
                borderRadius: "var(--pw-r-pill)",
              }}
            >
              <BadgeCheck size={13} /> Negocio Oficial
            </span>
          )}
          {negociosAliados.has(String(business._id)) && <AliadoChip />}
          <span
            style={{
              fontSize: 11, fontWeight: 600, padding: "5px 12px",
              borderRadius: "var(--pw-r-pill)",
              background: "rgba(255,255,255,0.08)", color: "var(--pw-on-dark-soft)",
              border: "0.5px solid var(--pw-line-dark)",
            }}
          >
            {typeLabel}
          </span>
        </div>

        {/* Title */}
        <h1
          style={{
            fontSize: 36, lineHeight: 1.0, letterSpacing: "-0.03em",
            fontWeight: 500, marginBottom: "var(--pw-s3)",
          }}
        >
          {business.businessName}
        </h1>

        {/* Meta row */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--pw-s4)", color: "var(--pw-on-dark-soft)", fontSize: 14 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <MapPin size={14} /> {business.city}
          </span>
          {business.address && (
            <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
              {business.address}
            </span>
          )}
          {business.rating != null && business.rating > 0 && (
            <span style={{ display: "flex", alignItems: "center", gap: 4, color: "#fff" }}>
              <Star size={14} fill="currentColor" strokeWidth={0} />
              {business.rating.toFixed(1)}
              {business.totalReviews != null && (
                <span style={{ color: "var(--pw-on-dark-soft)" }}>({business.totalReviews})</span>
              )}
            </span>
          )}
        </div>

        {/* CTA buttons */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--pw-s3)", marginTop: "var(--pw-s6)" }}>
          {(business.productosVisibles ?? 0) > 0 && (
            <a href="#tienda" className="pw-btn pw-btn-light" style={{ textDecoration: "none" }} data-testid="ver-tienda">
              <ShoppingBag size={16} /> Ver tienda ({business.productosVisibles})
            </a>
          )}
          {business.phone && (
            <button className="pw-btn pw-btn-light" onClick={handleContact}>
              <MessageCircle size={16} /> Contactar
            </button>
          )}
          {business.phone && (
            <a
              href={`tel:${business.phone}`}
              className="pw-btn pw-btn-ghost"
              style={{ width: 46, padding: 0, textDecoration: "none" }}
            >
              <Phone size={18} />
            </a>
          )}
        </div>
      </section>

      {/* ═══════ CONTENT — light section ═══════ */}
      <section
        style={{
          background: "var(--pw-bg-white)",
          color: "var(--pw-ink)",
          padding: "var(--pw-s8) var(--pw-s5)",
          paddingBottom: "calc(var(--pw-s12) + 5rem + env(safe-area-inset-bottom))",
        }}
      >
        <div style={{ maxWidth: 640, margin: "0 auto" }}>

          {/* Description */}
          <p
            style={{
              fontSize: 16, lineHeight: 1.6, color: "var(--pw-ink-soft)",
              maxWidth: "48ch", marginBottom: "var(--pw-s8)",
            }}
          >
            {business.description}
          </p>

          {/* Links */}
          {(business.website || business.instagram) && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--pw-s4)", marginBottom: "var(--pw-s8)" }}>
              {business.website && (
                <a
                  href={business.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: "inline-flex", alignItems: "center", gap: 6,
                    fontSize: 14, fontWeight: 500, color: "var(--pw-bg-green)",
                    textDecoration: "none",
                  }}
                >
                  <Globe size={14} /> {business.website.replace(/^https?:\/\//, "")}
                </a>
              )}
              {business.instagram && (
                <a
                  href={`https://instagram.com/${business.instagram}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: "inline-flex", alignItems: "center", gap: 6,
                    fontSize: 14, fontWeight: 500, color: "var(--pw-bg-green)",
                    textDecoration: "none",
                  }}
                >
                  <Instagram size={14} /> @{business.instagram}
                </a>
              )}
            </div>
          )}

          {/* ── Tienda (fase 1, 23/11) ── */}
          <TiendaVitrina
            businessId={business._id}
            businessName={business.businessName}
            esMiNegocio={Boolean(yo && yo._id === business.userId)}
          />

          {/* ── Services ── */}
          {business.services.length > 0 && (
            <div style={{ marginBottom: "var(--pw-s8)" }}>
              <h2 style={{ fontSize: 24, fontWeight: 500, letterSpacing: "-0.02em", marginBottom: "var(--pw-s5)" }}>
                Servicios
              </h2>
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--pw-s3)" }}>
                {business.services.map((svc: any, i: number) => (
                  <div key={i} id={`servicio-${i}`}>
                    {/* Service row */}
                    <div
                      style={{
                        display: "flex", alignItems: "center", justifyContent: "space-between",
                        padding: "var(--pw-s4) 0",
                        borderBottom: bookingServiceIdx !== i && i < business.services.length - 1 ? "1px solid var(--pw-line)" : "none",
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p style={{ fontSize: 16, fontWeight: 500, color: "var(--pw-ink)" }}>{svc.name}</p>
                        {svc.description && (
                          <p style={{ fontSize: 13, color: "var(--pw-ink-soft)", marginTop: 2 }}>{svc.description}</p>
                        )}
                        {svc.duration && (
                          <p style={{ fontSize: 12, color: "var(--pw-ink-soft)", marginTop: 2 }}>{svc.duration}</p>
                        )}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: "var(--pw-s3)", flexShrink: 0, marginLeft: "var(--pw-s4)" }}>
                        <span style={{ fontSize: 16, fontWeight: 500, color: "var(--pw-bg-green)" }}>
                          {formatPrice(svc.price)}
                        </span>
                        {bookingServiceIdx !== i && (
                          <button
                            className="pw-btn pw-btn-green"
                            style={{ fontSize: 13, padding: "6px 16px", minHeight: 36 }}
                            onClick={() => {
                              resetBookingForm();
                              setBookingServiceIdx(i);
                            }}
                          >
                            Reservar
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Inline booking form */}
                    {bookingServiceIdx === i && (
                      <div
                        style={{
                          padding: "var(--pw-s5)",
                          background: "var(--pw-bg-soft, #f8f8f6)",
                          borderRadius: 16,
                          marginTop: "var(--pw-s3)",
                          marginBottom: "var(--pw-s4)",
                          border: "1px solid var(--pw-line)",
                        }}
                      >
                        {/* Header */}
                        <div style={{ marginBottom: "var(--pw-s5)" }}>
                          <p style={{ fontSize: 17, fontWeight: 600, color: "var(--pw-ink)", letterSpacing: "-0.01em" }}>
                            {svc.name}
                          </p>
                          <p style={{ fontSize: 15, color: "var(--pw-bg-green)", fontWeight: 500, marginTop: 2 }}>
                            {formatPrice(svc.price)}
                          </p>
                        </div>

                        {/* Date */}
                        <div style={{ marginBottom: "var(--pw-s4)" }}>
                          <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: "var(--pw-ink)", marginBottom: 6 }}>
                            Fecha *
                          </label>
                          <input
                            type="date"
                            value={bookingDate}
                            onChange={(e) => setBookingDate(e.target.value)}
                            min={new Date().toISOString().split("T")[0]}
                            style={inputStyle}
                          />
                        </div>

                        {/* Time */}
                        <div style={{ marginBottom: "var(--pw-s4)" }}>
                          <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: "var(--pw-ink)", marginBottom: 6 }}>
                            Hora *
                          </label>
                          <input
                            type="time"
                            value={bookingTime}
                            onChange={(e) => setBookingTime(e.target.value)}
                            style={inputStyle}
                          />
                        </div>

                        {/* Pet name */}
                        <div style={{ marginBottom: "var(--pw-s4)" }}>
                          <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: "var(--pw-ink)", marginBottom: 6 }}>
                            Nombre de la mascota
                          </label>
                          <input
                            type="text"
                            placeholder="Ej: Luna"
                            value={bookingPetName}
                            onChange={(e) => setBookingPetName(e.target.value)}
                            style={inputStyle}
                          />
                        </div>

                        {/* Pet type */}
                        <div style={{ marginBottom: "var(--pw-s4)" }}>
                          <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: "var(--pw-ink)", marginBottom: 6 }}>
                            Tipo de mascota
                          </label>
                          <select
                            value={bookingPetType}
                            onChange={(e) => setBookingPetType(e.target.value)}
                            style={{ ...inputStyle, appearance: "auto" }}
                          >
                            <option value="">Seleccionar...</option>
                            <option value="Perro">Perro</option>
                            <option value="Gato">Gato</option>
                            <option value="Otro">Otro</option>
                          </select>
                        </div>

                        {/* Note */}
                        <div style={{ marginBottom: "var(--pw-s5)" }}>
                          <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: "var(--pw-ink)", marginBottom: 6 }}>
                            Nota para el negocio
                          </label>
                          <textarea
                            placeholder="Algún dato que quieras compartir..."
                            value={bookingNote}
                            onChange={(e) => setBookingNote(e.target.value)}
                            rows={3}
                            style={{ ...inputStyle, minHeight: 80, resize: "vertical" }}
                          />
                        </div>

                        {/* Actions */}
                        <button
                          className="pw-btn pw-btn-green"
                          style={{ width: "100%", marginBottom: "var(--pw-s3)" }}
                          disabled={bookingSubmitting}
                          onClick={() => handleBookingSubmit(svc)}
                        >
                          {bookingSubmitting ? "Enviando..." : "Confirmar reserva"}
                        </button>
                        <button
                          type="button"
                          onClick={resetBookingForm}
                          style={{
                            width: "100%",
                            background: "none",
                            border: "none",
                            color: "var(--pw-ink-soft)",
                            fontSize: 14,
                            fontWeight: 500,
                            fontFamily: "var(--pw-font)",
                            cursor: "pointer",
                            padding: "8px 0",
                          }}
                        >
                          Cancelar
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Operating Hours ── */}
          {business.operatingHours && (
            <div style={{ marginBottom: "var(--pw-s8)" }}>
              <h2 style={{ fontSize: 24, fontWeight: 500, letterSpacing: "-0.02em", marginBottom: "var(--pw-s5)", display: "flex", alignItems: "center", gap: 8 }}>
                <Clock size={18} style={{ color: "var(--pw-ink-soft)" }} /> Horarios
              </h2>
              <div>
                {Object.entries(business.operatingHours).map(([day, schedule]: [string, any]) => (
                  <div
                    key={day}
                    style={{
                      display: "flex", alignItems: "center", justifyContent: "space-between",
                      padding: "var(--pw-s3) 0",
                      borderBottom: "1px solid var(--pw-line)",
                      fontSize: 14,
                    }}
                  >
                    <span style={{ fontWeight: 500, color: "var(--pw-ink)" }}>{DAY_LABELS[day] ?? day}</span>
                    {schedule?.closed || !schedule ? (
                      <span style={{ fontSize: 12, color: "var(--pw-ink-soft)" }}>Cerrado</span>
                    ) : (
                      <span style={{ color: "var(--pw-ink-soft)", fontWeight: 400 }}>
                        {schedule.open} – {schedule.close}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Gallery ── */}
          {(business as any).galleryUrls && (business as any).galleryUrls.length > 0 && (
            <div>
              <h2 style={{ fontSize: 24, fontWeight: 500, letterSpacing: "-0.02em", marginBottom: "var(--pw-s5)" }}>
                Galería
              </h2>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--pw-s3)" }}>
                {(business as any).galleryUrls.map((url: string, i: number) => (
                  <div key={i} style={{ aspectRatio: "1", borderRadius: "var(--pw-r-card)", overflow: "hidden", cursor: "pointer" }} onClick={() => setLightboxIndex(i)}>
                    <img src={url} alt={`Foto ${i + 1}`} style={{ width: "100%", height: "100%", objectFit: "cover" }} loading="lazy" />
                  </div>
                ))}
              </div>
              {lightboxIndex !== null && (
                <Lightbox
                  images={(business as any).galleryUrls}
                  initialIndex={lightboxIndex}
                  onClose={() => setLightboxIndex(null)}
                />
              )}
            </div>
          )}
        </div>
      </section>

      {/* ═══════ Sticky CTA ═══════ */}
      {business.phone && (
        <div
          style={{
            position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 50,
            background: "var(--pw-bg-dark)",
            padding: "var(--pw-s4) var(--pw-s5)",
            paddingBottom: "max(var(--pw-s4), env(safe-area-inset-bottom))",
          }}
        >
          <button
            className="pw-btn"
            onClick={handleContact}
            style={{
              width: "100%", background: "var(--pw-bg-green)", color: "var(--pw-cream)",
              maxWidth: 640, margin: "0 auto", display: "flex",
            }}
          >
            <MessageCircle size={18} /> Contactar por WhatsApp
          </button>
        </div>
      )}
    </div>
  );
}
