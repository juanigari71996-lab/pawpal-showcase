import { useRef, useState } from 'react'
import { useMutation, useQuery } from 'convex/react'
import { ConvexError } from 'convex/values'
import { api } from '@convex/api'
import type { Id } from '@convex/dataModel'
import { Check, Copy, ExternalLink, FileText, Loader2, Paperclip, AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { nombreRed } from '@/components/pago/datos-cobro-card'

const MAX = 10 * 1024 * 1024
// Los mismos tipos que acepta el servidor (convex/_helpers/pagoReglas.ts, revisión 10/11 L4)
const TIPOS = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf']

function mensaje(e: unknown, def: string) {
  // Los mensajes para la persona vienen como ConvexError (un Error común llega como "Server Error")
  if (e instanceof ConvexError) return typeof e.data === 'string' ? e.data : def
  if (!(e instanceof Error)) return def
  return e.message.replace(/^[\s\S]*?Uncaught Error: /, '').split('\n')[0].replace(/\s+at .*$/, '') || def
}

function monto(n: number, moneda: string) {
  try {
    return new Intl.NumberFormat('es-AR', { style: 'currency', currency: moneda, maximumFractionDigits: 0 }).format(n)
  } catch {
    return `$ ${Math.round(n).toLocaleString('es-AR')}`
  }
}

function abrir(url: string) {
  // En la app abre Mercado Pago (o el navegador) y al volver sigue en la reserva
  window.open(url, '_blank', 'noopener')
}

/** Botón que pide el link del comprobante recién cuando se toca (no carga archivos de más). */
function VerComprobante({ bookingId, className }: { bookingId: Id<'bookings'>; className?: string }) {
  const [pedir, setPedir] = useState(false)
  const c = useQuery(api.pagoDirecto.verComprobante, pedir ? { bookingId } : 'skip')
  if (pedir && c?.url) {
    return (
      <a href={c.url} target="_blank" rel="noopener noreferrer" className={className} data-qa="comprobante-abrir">
        <FileText className="w-4 h-4" /> Abrir comprobante
      </a>
    )
  }
  return (
    <button type="button" onClick={() => setPedir(true)} className={className} data-qa="comprobante-ver">
      {pedir && c === undefined ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />} Ver comprobante
    </button>
  )
}

function useSubirComprobante(bookingId: Id<'bookings'>) {
  const generateUploadUrl = useMutation(api.files.generateUploadUrl)
  const subir = useMutation(api.pagoDirecto.subirComprobante)
  const [subiendo, setSubiendo] = useState(false)
  const onFile = async (file: File | undefined) => {
    if (!file) return
    if (file.size > MAX) { toast.error('El archivo es muy pesado (máximo 10 MB)'); return }
    if (!TIPOS.includes(file.type.toLowerCase())) {
      toast.error('Mandá una foto (JPG, PNG, WEBP o HEIC), una captura o un PDF del comprobante'); return
    }
    setSubiendo(true)
    try {
      const url = await generateUploadUrl()
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': file.type }, body: file })
      if (!res.ok) throw new Error('No se pudo subir el archivo. Probá de nuevo.')
      const { storageId } = await res.json()
      const r = await subir({ bookingId, storageId })
      if (r && r.ok === false) { toast.error(r.error); return }
      toast.success('Comprobante enviado. Le avisamos al cuidador.')
    } catch (e) {
      toast.error(mensaje(e, 'No se pudo enviar el comprobante'))
    } finally {
      setSubiendo(false)
    }
  }
  return { subiendo, onFile }
}

/**
 * Dueño, en Mis reservas: pagarle al cuidador (link de MP o alias) y adjuntar el comprobante.
 * Aparece cuando el cuidador aceptó. PawPal no cobra ni toca la plata.
 */
export function PagarReserva({ bookingId }: { bookingId: Id<'bookings'> }) {
  const d = useQuery(api.pagoDirecto.datosParaPagar, { bookingId })
  const { subiendo, onFile } = useSubirComprobante(bookingId)
  const input = useRef<HTMLInputElement>(null)
  const [copiado, setCopiado] = useState(false)
  const [transferir, setTransferir] = useState(false)

  if (!d) return null

  const elegir = () => input.current?.click()
  const fileInput = (
    <input
      ref={input}
      type="file"
      accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf"
      className="hidden"
      data-qa="comprobante-input"
      onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; onFile(f) }}
    />
  )
  const linkBtn = 'inline-flex items-center gap-1.5 text-sm font-semibold text-pp-green hover:underline'

  if (d.cancelada) {
    return (
      <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 space-y-2" data-qa="pago-cancelada">
        <div className="flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
          <p className="text-sm text-amber-900">
            {d.pagoEstado === 'recibido'
              ? `${d.cuidador} había confirmado tu pago de ${monto(d.monto, d.moneda)}.`
              : `Le habías informado a ${d.cuidador} un pago de ${monto(d.monto, d.moneda)}.`}{' '}
            La reserva se canceló: coordinen la devolución por el chat.
          </p>
        </div>
        {d.tieneComprobante && <VerComprobante bookingId={bookingId} className={linkBtn} />}
      </div>
    )
  }

  if (d.pagoEstado === 'recibido') {
    return (
      <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-3 flex items-center gap-2 flex-wrap" data-qa="pago-estado-recibido">
        <Check className="w-4 h-4 text-emerald-600 shrink-0" />
        <p className="text-sm font-semibold text-emerald-800 flex-1 min-w-0">{d.cuidador} confirmó que recibió tu pago</p>
        {d.tieneComprobante && <VerComprobante bookingId={bookingId} className={linkBtn} />}
      </div>
    )
  }

  if (d.pagoEstado === 'enviado') {
    return (
      <div className="rounded-xl bg-sky-50 border border-sky-100 p-3 space-y-2" data-qa="pago-estado-enviado">
        {fileInput}
        <p className="text-sm font-semibold text-sky-900">Comprobante enviado. Esperando que {d.cuidador} confirme que le llegó.</p>
        <div className="flex gap-4 flex-wrap">
          <VerComprobante bookingId={bookingId} className={linkBtn} />
          <button type="button" onClick={elegir} disabled={subiendo} className={linkBtn} data-qa="comprobante-cambiar">
            {subiendo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Paperclip className="w-4 h-4" />} Cambiar comprobante
          </button>
        </div>
      </div>
    )
  }

  const copiarTexto = async (texto: string, ok: string) => {
    try {
      await navigator.clipboard.writeText(texto)
      toast.success(ok)
    } catch {
      toast.error('No se pudo copiar. Mantené apretado el texto para copiarlo.')
    }
  }

  const copiar = async () => {
    if (!d.alias) return
    try {
      await navigator.clipboard.writeText(d.alias)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
      toast.success('Alias copiado')
    } catch {
      toast.error('No se pudo copiar. Mantené apretado el alias para copiarlo.')
    }
  }

  // Ítem 8 (23/11): si eligió efectivo, no se le pide transferir ni adjuntar comprobante; transferir queda como opción
  const puedeTransferir = !!(d.link || d.alias || d.usdt)
  if (d.efectivo && !transferir && d.pagoEstado !== 'no_llego') {
    return (
      <div className="rounded-2xl border border-pp-border/60 bg-white p-4 space-y-2" data-qa="pagar-efectivo">
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-bold text-pp-text">Le pagás en efectivo a {d.cuidador}</p>
          <p className="text-lg font-black text-pp-text">{monto(d.monto, d.moneda)}</p>
        </div>
        <p className="text-sm text-pp-muted">
          Se lo das directo, como lo acuerden por el chat. Cuando le pagues, {d.cuidador} marca que lo recibió.
        </p>
        {puedeTransferir && (
          <button type="button" onClick={() => setTransferir(true)} className={linkBtn} data-qa="pagar-preferis-transferir">
            ¿Preferís transferirle?
          </button>
        )}
        <p className="text-[11px] text-pp-muted/80">Hoy PawPal no cobra comisión: el cuidador cobra el 100 %.</p>
      </div>
    )
  }

  return (
    <div className="rounded-2xl border-2 border-pp-green/30 bg-pp-green/5 p-4 space-y-3" data-qa="pagar-reserva">
      {fileInput}
      {d.pagoEstado === 'no_llego' && (
        <div className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 p-2.5" data-qa="pago-estado-no-llego">
          <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
          <p className="text-xs text-amber-800">
            {d.cuidador} dice que el pago todavía no le llegó. Revisá el comprobante, escribile por el chat o mandá uno nuevo.
          </p>
        </div>
      )}
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-bold text-pp-text">Pagale a {d.cuidador}</p>
        <p className="text-lg font-black text-pp-text" data-qa="pagar-monto">{monto(d.monto, d.moneda)}</p>
      </div>

      {d.link && (
        <Button
          onClick={() => abrir(d.link!)}
          className="w-full h-12 rounded-xl font-bold bg-[#009EE3] hover:bg-[#0088c4] text-white gap-2"
          data-qa="pagar-mp"
        >
          Pagar con Mercado Pago <ExternalLink className="w-4 h-4" />
        </Button>
      )}
      {d.link && (
        <p className="-mt-1 text-[11px] text-pp-muted text-center" data-qa="pagar-mp-medios">Tarjeta de crédito, débito o dinero en Mercado Pago</p>
      )}

      {d.alias && (
        <div className="flex items-center gap-2 rounded-xl bg-white border border-pp-border/60 p-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] text-pp-muted">{d.link ? 'O transferí al alias' : 'Transferí al alias'}</p>
            <p className="font-mono font-bold text-pp-text break-all select-all" data-qa="pagar-alias">{d.alias}</p>
            {d.titular && <p className="text-[11px] text-pp-muted mt-0.5">A nombre de {d.titular}</p>}
          </div>
          <Button variant="outline" size="sm" onClick={copiar} className="shrink-0 rounded-lg gap-1" data-qa="pagar-copiar">
            {copiado ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {copiado ? 'Copiado' : 'Copiar'}
          </Button>
        </div>
      )}

      {d.usdt && (
        <div className="flex items-center gap-2 rounded-xl bg-white border border-pp-border/60 p-3" data-qa="pagar-usdt">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] text-pp-muted">USDT · red {nombreRed(d.usdtRed)}</p>
            <p className="font-mono text-xs font-bold text-pp-text break-all select-all">{d.usdt}</p>
            <p className="text-[11px] text-amber-700 mt-0.5">Mandá solo por esa red. Calculá el monto con {d.cuidador}.</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => copiarTexto(d.usdt!, 'Dirección copiada')} className="shrink-0 rounded-lg gap-1" data-qa="pagar-usdt-copiar">
            <Copy className="w-4 h-4" /> Copiar
          </Button>
        </div>
      )}

      {!d.link && !d.alias && !d.usdt && (
        <p className="text-sm text-pp-muted" data-qa="pagar-sin-datos">
          {d.cuidador} todavía no cargó cómo cobrar. Pedile el alias por el chat y, cuando le pagues, adjuntá el comprobante acá.
        </p>
      )}

      <Button
        variant="outline"
        onClick={elegir}
        disabled={subiendo}
        className="w-full h-11 rounded-xl font-bold border-pp-green/40 text-pp-green gap-2"
        data-qa="comprobante-adjuntar"
      >
        {subiendo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Paperclip className="w-4 h-4" />}
        {subiendo ? 'Enviando...' : 'Ya pagué: adjuntar comprobante'}
      </Button>
      <p className="text-[11px] text-pp-muted/80 text-center">Le pagás directo a {d.cuidador}. Hoy PawPal no cobra comisión: el cuidador cobra el 100 %.</p>
    </div>
  )
}

/**
 * Cuidador, en Reservas: ver el comprobante del dueño y confirmar "Recibido" o "No me llegó".
 */
export function PagoDelDueno({ booking }: {
  booking: {
    _id: Id<'bookings'>
    status: string
    pagoEstado?: string | null
    comprobanteId?: unknown
    paymentMethod?: string | null
    owner?: { name?: string } | null
    totalPrice?: number
    currency?: string | null
    /** Lo decide el servidor: reservas desde que salió el pago directo, sin Mercado Pago integrado (revisión 10/11, M2) */
    pagoDirecto?: boolean
  }
}) {
  const confirmar = useMutation(api.pagoDirecto.confirmarPago)
  const [enviando, setEnviando] = useState<null | 'si' | 'no'>(null)
  if (!booking.pagoDirecto) return null
  const dueno = String(booking.owner?.name ?? 'El dueño').trim().split(/\s+/)[0] || 'El dueño'
  const linkBtn = 'inline-flex items-center gap-1.5 text-sm font-semibold text-pp-green hover:underline'
  const total = typeof booking.totalPrice === 'number' ? monto(booking.totalPrice, booking.currency ?? 'ARS') : null

  // Cancelada con un pago informado: solo lectura, para coordinar la devolución (H2)
  if (booking.status === 'cancelled') {
    if (!booking.pagoEstado) return null
    return (
      <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 space-y-2" data-qa="cobro-cancelada">
        <div className="flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
          <p className="text-sm text-amber-900">
            {booking.pagoEstado === 'recibido' ? `Habías confirmado el pago de ${dueno}` : `${dueno} te había informado un pago`}
            {total ? ` de ${total}` : ''}. La reserva se canceló: coordinen la devolución por el chat.
          </p>
        </div>
        {!!booking.comprobanteId && <VerComprobante bookingId={booking._id} className={linkBtn} />}
      </div>
    )
  }

  const pagable = ['accepted', 'in_progress', 'completed', 'needs_confirmation', 'disputed', 'payout_pending', 'paid_out'].includes(booking.status)
  if (!pagable) return null

  const responder = async (recibido: boolean) => {
    // "Recibido" no se puede deshacer: se confirma antes (revisión 10/11, L12)
    if (recibido && !window.confirm(`¿Te llegó el pago${total ? ` de ${total}` : ''}? Después no se puede cambiar.`)) return
    setEnviando(recibido ? 'si' : 'no')
    try {
      await confirmar({ bookingId: booking._id, recibido })
      toast.success(recibido ? 'Listo, le avisamos que recibiste el pago' : `Le avisamos a ${dueno} que no te llegó`)
    } catch (e) {
      toast.error(mensaje(e, 'No se pudo guardar'))
    } finally {
      setEnviando(null)
    }
  }

  if (booking.pagoEstado === 'recibido') {
    return (
      <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-3 flex items-center gap-2 flex-wrap" data-qa="cobro-recibido">
        <Check className="w-4 h-4 text-emerald-600 shrink-0" />
        <p className="text-sm font-semibold text-emerald-800 flex-1 min-w-0">Pago recibido</p>
        {!!booking.comprobanteId && <VerComprobante bookingId={booking._id} className={linkBtn} />}
      </div>
    )
  }

  if (booking.pagoEstado === 'enviado') {
    return (
      <div className="rounded-2xl border-2 border-sky-200 bg-sky-50 p-4 space-y-3" data-qa="cobro-comprobante">
        <p className="font-bold text-sky-900">{dueno} te mandó el comprobante de pago</p>
        {total && <p className="text-sm text-sky-900" data-qa="cobro-monto">Tenías que recibir <span className="font-bold">{total}</span></p>}
        <VerComprobante bookingId={booking._id} className={linkBtn} />
        <p className="text-xs text-sky-900/80">Fijate en tu cuenta si te llegó la plata y confirmalo.</p>
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => responder(true)} disabled={!!enviando} className="rounded-xl font-bold bg-pp-green hover:bg-pp-dark" data-qa="cobro-si">
            {enviando === 'si' ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Recibido'}
          </Button>
          <Button variant="outline" onClick={() => responder(false)} disabled={!!enviando} className="rounded-xl font-bold" data-qa="cobro-no">
            {enviando === 'no' ? <Loader2 className="w-4 h-4 animate-spin" /> : 'No me llegó'}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex items-center gap-2 flex-wrap text-xs text-pp-muted" data-qa="cobro-pendiente">
      <span className="flex-1 min-w-0">
        {booking.pagoEstado === 'no_llego'
          ? `Le avisaste a ${dueno} que el pago no te llegó.`
          : booking.paymentMethod === 'cash'
            ? `${dueno} eligió pagarte en efectivo. Cuando te pague, tocá "Ya me pagó".`
            : `Cuando ${dueno} te pague, te llega el comprobante acá.`}
      </span>
      <button type="button" onClick={() => responder(true)} disabled={!!enviando} className={linkBtn} data-qa="cobro-marcar">
        {enviando === 'si' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Ya me pagó
      </button>
    </div>
  )
}
