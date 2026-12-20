import { useSearchParams, useNavigate, Navigate } from 'react-router'
import { useVolver } from "@/lib/volver";
import { useQuery, useMutation } from 'convex/react'
import { api } from '@convex/api'
import { Id } from '@convex/dataModel'
import {
  Check, Clock, XCircle, MessageCircle,
  Home, Calendar, PawPrint, CreditCard, ArrowRight
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { useConfetti } from '@/hooks/use-confetti'
import { PawLoaderFullscreen } from '@/components/ui/paw-loader'
import { useCurrency } from '@/lib/currency-context'
import { SiAlgoSaleMal } from '@/components/shared/si-algo-sale-mal'

type MpStatus = 'approved' | 'pending' | 'rejected' | null

export default function BookingSuccessPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const volver = useVolver("/explorar")
  const { fireCelebration } = useConfetti()
  const { convertPrice } = useCurrency()
  const confettiFired = useRef(false)
  const getOrCreateConversation = useMutation(api.messages.getOrCreateConversationId)

  const bookingId = searchParams.get('id') as Id<"bookings"> | null
  const mpStatus = searchParams.get('collection_status') as MpStatus
  const mpPaymentId = searchParams.get('collection_id')

  const bookingData = useQuery(
    api.bookings.getBooking,
    bookingId ? { bookingId } : "skip"
  )
  const paymentData = useQuery(
    api.payments.getPaymentByBooking,
    bookingId ? { bookingId } : "skip"
  )

  useEffect(() => {
    if (!confettiFired.current && (mpStatus === 'approved' || !mpStatus)) {
      confettiFired.current = true
      setTimeout(() => fireCelebration(), 400)
    }
  }, [])

  if (!bookingId) return <Navigate to="/" replace />
  if (bookingData === undefined) return <PawLoaderFullscreen message="Cargando tu reserva..." />

  if (bookingData === null) {
    return (
      <div className="min-h-screen bg-pp-bg flex flex-col items-center justify-center p-6">
        <h1 className="text-xl font-bold text-pp-text mb-2">Reserva no encontrada</h1>
        <p className="text-pp-muted mb-6 text-center">No pudimos encontrar los detalles de tu reserva.</p>
        <Button onClick={() => navigate('/')} className="bg-pp-green hover:bg-pp-dark rounded-xl">Volver al inicio</Button>
      </div>
    )
  }

  const { booking, sitter, service, pets } = bookingData
  const effectivePaymentStatus: MpStatus =
    paymentData?.mpStatus === 'approved' ? 'approved'
    : paymentData?.mpStatus === 'pending' || paymentData?.mpStatus === 'in_process' ? 'pending'
    : paymentData?.mpStatus === 'rejected' ? 'rejected'
    : mpStatus

  const isMpPayment = !!mpPaymentId || paymentData?.paymentMethod === 'mercadopago'
  const bookingDate = booking.startDate ?? booking.date

  const sitterFirstName = (sitter as any)?.name?.split(' ')[0] ?? 'el cuidador'
  const openChat = async () => {
    const sitterId = (sitter as any)?._id
    if (!sitterId) { navigate('/messages'); return }
    try {
      const convId = await getOrCreateConversation({ otherUserId: sitterId })
      navigate(`/messages/${convId}`)
    } catch {
      toast.error('No pudimos abrir el chat. Probá desde Mensajes.')
      navigate('/messages')
    }
  }

  const isRejected = effectivePaymentStatus === 'rejected'
  const isPending = effectivePaymentStatus === 'pending'

  // Ítem 8 (23/11): lo que sigue depende de cómo eligió pagar y de si el cuidador ya aceptó. Sin plazos que no existen.
  const metodo = (booking as any).paymentMethod as string | undefined
  const yaAcepto = booking.status !== 'pending'
  const pasos: { label: string; done?: boolean; next?: boolean }[] = [
    { label: 'Reserva enviada', done: true },
    yaAcepto ? { label: `${sitterFirstName} la aceptó`, done: true } : { label: `${sitterFirstName} la acepta`, next: true },
    ...(isMpPayment
      ? []
      : [{
          label: metodo === 'transfer'
            ? 'Le pagás desde Mis reservas y le mandás el comprobante'
            : metodo === 'cash'
              ? `Le pagás en efectivo a ${sitterFirstName}, como lo acuerden`
              : `Le pagás directo a ${sitterFirstName}, como lo acuerden`,
          next: yaAcepto,
        }]),
    { label: 'Día del servicio' },
    { label: 'Dejás tu reseña' },
  ]

  return (
    <div className="min-h-screen bg-pp-bg py-10 px-4">
      <div className="max-w-md mx-auto space-y-6">

        {/* Header */}
        <div className="text-center space-y-4 pt-4">
          {isRejected ? (
            <>
              <div className="mx-auto w-20 h-20 bg-red-50 rounded-full flex items-center justify-center">
                <XCircle className="w-10 h-10 text-red-500" />
              </div>
              <h1 className="text-[28px] font-bold leading-tight tracking-tight text-pp-text">
                Pago rechazado
              </h1>
              <p className="text-pp-muted text-sm max-w-xs mx-auto">
                Mercado Pago no pudo procesar tu pago. Podés intentar con otro método.
              </p>
            </>
          ) : isPending ? (
            <>
              <div className="mx-auto w-20 h-20 bg-amber-50 rounded-full flex items-center justify-center">
                <Clock className="w-10 h-10 text-amber-500" />
              </div>
              <h1 className="text-[28px] font-bold leading-tight tracking-tight text-pp-text">
                Pago en proceso
              </h1>
              <p className="text-pp-muted text-sm max-w-xs mx-auto">
                Tu pago está siendo procesado. Te avisamos cuando se acredite.
              </p>
            </>
          ) : (
            <>
              <div className="mx-auto w-20 h-20 bg-pp-green rounded-full flex items-center justify-center shadow-lg shadow-pp-green/20">
                <Check className="w-10 h-10 text-white stroke-[3px]" />
              </div>
              <h1 className="text-[28px] font-bold leading-tight tracking-tight text-pp-text">
                {isMpPayment && effectivePaymentStatus === 'approved' ? '¡Pago confirmado!' : '¡Listo! Reserva enviada'}
              </h1>
              <p className="text-pp-muted text-sm max-w-xs mx-auto">
                {isMpPayment && effectivePaymentStatus === 'approved'
                  ? <>Tu pago fue aprobado. Enviamos la solicitud a <strong className="text-pp-text">{sitter?.name}</strong>.</>
                  : <>Enviamos tu solicitud a <strong className="text-pp-text">{sitter?.name}</strong>. Te avisamos cuando la acepte.</>}
              </p>
            </>
          )}
        </div>

        {/* Details card */}
        <div className="bg-white rounded-2xl border border-pp-border/60 overflow-hidden">
          <div className="p-5 space-y-4">
            {bookingDate && (
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center shrink-0">
                  <Calendar className="w-4 h-4 text-blue-600" />
                </div>
                <div>
                  <p className="text-[11px] text-pp-muted font-bold uppercase tracking-wider">Fecha</p>
                  <p className="font-bold text-pp-text text-sm">
                    {format(new Date(bookingDate + 'T12:00:00'), 'PPP', { locale: es })}
                  </p>
                </div>
              </div>
            )}

            {booking.startTime && (
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-50 flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4 text-amber-600" />
                </div>
                <div>
                  <p className="text-[11px] text-pp-muted font-bold uppercase tracking-wider">Horario</p>
                  <p className="font-bold text-pp-text text-sm">
                    {booking.startTime} — {(service as any)?.duration ?? ''}
                  </p>
                </div>
              </div>
            )}

            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 flex items-center justify-center shrink-0">
                <PawPrint className="w-4 h-4 text-emerald-600" />
              </div>
              <div>
                <p className="text-[11px] text-pp-muted font-bold uppercase tracking-wider">Mascotas</p>
                <p className="font-bold text-pp-text text-sm">
                  {pets && pets.length > 0
                    ? pets.map((p: any) => p?.name).filter(Boolean).join(', ')
                    : 'Mascotas seleccionadas'}
                </p>
              </div>
            </div>

            {isMpPayment && (effectivePaymentStatus === 'approved' || isPending) && (
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#009EE3]/10 flex items-center justify-center shrink-0">
                  <CreditCard className="w-4 h-4 text-[#009EE3]" />
                </div>
                <div>
                  <p className="text-[11px] text-pp-muted font-bold uppercase tracking-wider">Pago</p>
                  <p className="font-bold text-pp-text text-sm">
                    {effectivePaymentStatus === 'approved'
                      ? `Aprobado via Mercado Pago${mpPaymentId ? ` · #${mpPaymentId}` : ''}`
                      : 'Pendiente de acreditación'}
                  </p>
                </div>
              </div>
            )}
            {!isMpPayment && (
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-50 flex items-center justify-center shrink-0">
                  <CreditCard className="w-4 h-4 text-amber-600" />
                </div>
                <div>
                  <p className="text-[11px] text-pp-muted font-bold uppercase tracking-wider">Pago</p>
                  {/* Ítem 8 (23/11): el pago es siempre directo de vos al cuidador; no decir "efectivo" si eligió pagar desde la app */}
                  <p className="font-bold text-pp-text text-sm">{metodo === 'transfer'
                    ? `Cuando acepte, le pagás directo desde Mis reservas`
                    : metodo === 'cash'
                      ? `En efectivo, directo a ${sitterFirstName}`
                      : `Directo a ${sitterFirstName}, como lo acuerden`}</p>
                  <p className="text-xs text-pp-muted mt-0.5">Hoy PawPal no cobra comisión: el cuidador cobra el 100 %.</p>
                </div>
              </div>
            )}
          </div>

          {/* Total */}
          <div className="border-t border-pp-border/40 px-5 py-4 flex justify-between items-center bg-pp-bg/50">
            <span className="text-sm text-pp-muted font-medium">Total</span>
            <span className="text-xl font-black text-pp-green">{convertPrice(booking.totalPrice, (booking as any).currency === 'UYU' ? 'UYU' : 'ARS')}</span>
          </div>
        </div>

        {/* Qué sigue: línea de tiempo */}
        {!isRejected && (
          isPending ? (
            <div className="bg-amber-50 rounded-2xl p-4 border border-amber-100 space-y-2">
              <h4 className="text-sm font-bold text-amber-900">¿Qué sigue ahora?</h4>
              <ul className="text-xs text-amber-800 space-y-1.5 list-disc pl-4">
                <li>Tu pago está siendo procesado. Puede tardar hasta 2 días hábiles.</li>
                <li>Te avisamos cuando se acredite y el cuidador confirme.</li>
              </ul>
            </div>
          ) : (
            <ol className="bg-white rounded-2xl border border-pp-border/60 p-5" aria-label="Qué sigue">
              {pasos.map((it, idx, arr) => (
                <li key={it.label} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <span
                      className={
                        it.done
                          ? 'flex h-6 w-6 items-center justify-center rounded-full bg-pp-green'
                          : it.next
                            ? 'h-6 w-6 rounded-full border-2 border-pp-green bg-white'
                            : 'h-6 w-6 rounded-full border-2 border-pp-border bg-white'
                      }
                    >
                      {it.done && <Check className="h-3.5 w-3.5 text-white stroke-[3px]" />}
                    </span>
                    {idx < arr.length - 1 && <span className={it.done ? 'w-0.5 h-5 bg-pp-green' : 'w-0.5 h-5 bg-pp-border'} />}
                  </div>
                  <span className={it.done || it.next ? 'pt-0.5 text-[15px] font-bold text-pp-text' : 'pt-0.5 text-[15px] font-medium text-pp-muted'}>
                    {it.label}
                  </span>
                </li>
              ))}
            </ol>
          )
        )}

        {/* Si algo sale mal (23/11, ítem 21, WOOF-1) */}
        {!isRejected && <SiAlgoSaleMal />}

        {/* Actions */}
        <div className="space-y-3 pt-2">
          {isRejected ? (
            <>
              <Button className="w-full h-13 bg-pp-green hover:bg-pp-dark rounded-xl font-bold text-base shadow-sm" onClick={() => volver()}>
                Intentar nuevamente
              </Button>
              <Button variant="outline" className="w-full h-11 rounded-xl border-pp-border/60" onClick={() => navigate('/')}>
                <Home className="mr-2 w-4 h-4" /> Volver al inicio
              </Button>
            </>
          ) : (
            <>
              <Button
                className="w-full h-14 bg-pp-green hover:bg-pp-dark rounded-full font-bold text-base shadow-lg shadow-pp-green/20"
                onClick={openChat}
              >
                <MessageCircle className="mr-2 w-5 h-5" /> Escribirle a {sitterFirstName}
              </Button>
              <Button
                variant="ghost"
                className="w-full h-12 rounded-full font-bold text-base text-pp-text group"
                onClick={() => navigate('/owner/bookings')}
              >
                Ver mis reservas
                <ArrowRight className="ml-2 w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
