import { useEffect, useRef, useState } from 'react'
import { useVolver } from "@/lib/volver";
import { useParams, useNavigate, useSearchParams } from 'react-router'
import { useQuery, useMutation, useAction } from 'convex/react'
import { ConvexError } from 'convex/values'
import { api } from '@convex/api'
import { Id } from '@convex/dataModel'
import { bookingModeForService, serviceLocationForService } from '@/lib/services-config'
import { ServiceSelection } from '@/components/booking/service-selection'
import { DateTimeSelection } from '@/components/booking/date-time-selection'
import { PetSelection } from '@/components/booking/pet-selection'
import { BookingSummary } from '@/components/booking/booking-summary'
import { Checkout } from '@/components/booking/checkout'
import { useBookingStore } from '@/stores/booking-store'
import { useAuthenticatedUser } from '@/lib/mock-user'
import { useFormatPriceIn } from '@/lib/currency-context'
import { currencyForCity } from '@/lib/cities'
import { saveBookingDraft, loadBookingDraft, clearBookingDraft, toDay, fromDay } from '@/lib/booking-draft'
import { Button } from '@/components/ui/button'
import { ChevronLeft, Loader2 } from 'lucide-react'
import { PawLoaderFullscreen } from '@/components/ui/paw-loader'
import { toast } from 'sonner'
import { format } from 'date-fns'
import { SiAlgoSaleMal } from '@/components/shared/si-algo-sale-mal'

/**
 * Reserva en dos pantallas (antes eran cinco pasos):
 *   1. "Tu reserva": servicio + fecha/horario. Se puede armar SIN cuenta.
 *   2. "Confirmar": mascotas, resumen, términos y pago. Necesita sesión con modo cliente.
 * Sin cuenta, "Continuar" guarda el borrador en el dispositivo y manda a entrar o registrarse;
 * al volver, la reserva sigue en la pantalla 2. El servidor no cambia: misma createBooking.
 */
export default function NewBookingPage() {
  const { sitterId } = useParams()
  // El servicio elegido en el perfil llega como ?servicio=<id> (hallazgo #50)
  const [searchParams] = useSearchParams()
  const servicioElegido = searchParams.get('servicio')
  // "Reservar de nuevo" trae también las mascotas de la vez anterior (23/11, ítem 10)
  const mascotasPrevias = searchParams.get('mascotas')?.split(',').filter(Boolean)
  const navigate = useNavigate()
  const volver = useVolver(sitterId ? `/sitter/${sitterId}` : "/explorar")
  const { userId, isLoading: authLoading, isAuthenticated, isOwner } = useAuthenticatedUser()
  const store = useBookingStore()
  const { step, setSitter, reset, setPlatformSettings, setStep } = store
  const [isSubmitting, setIsSubmitting] = useState(false)

  const sitterData = useQuery(
    api.sitters.getSitterProfile,
    sitterId ? { userId: sitterId as Id<"users"> } : "skip"
  )
  const pets = useQuery(
    api.pets.getPetsByOwner,
    userId ? { ownerId: userId } : "skip"
  )
  const createBooking = useMutation(api.bookings.createBooking)
  const createMpPreference = useAction(api.payments.createPreference)
  const platformSettings = useQuery(api.admin.getPublicSettings, {})
  const formatPrice = useFormatPriceIn(currencyForCity(sitterData?.user?.city))

  useEffect(() => {
    reset()
    setStep(1)
  }, [sitterId, reset, setStep])

  useEffect(() => {
    if (sitterData && sitterData.user && sitterData.profile) {
      setSitter({
        user: sitterData.user,
        profile: sitterData.profile,
        services: sitterData.services as any,
        availability: sitterData.availability as any,
      })
    }
  }, [sitterData, setSitter])

  useEffect(() => {
    if (platformSettings) setPlatformSettings(platformSettings)
  }, [platformSettings, setPlatformSettings])

  // Una sola vez: borrador guardado en este dispositivo, o el servicio elegido en el perfil
  const restaurado = useRef(false)
  useEffect(() => {
    if (restaurado.current || !sitterData?.services || authLoading) return
    restaurado.current = true
    const services = sitterData.services as any[]
    const s = useBookingStore.getState()
    const draft = loadBookingDraft()
    if (draft && draft.sitterId === sitterId) {
      const svc = services.find((x) => x._id === draft.serviceId && x.isEnabled)
      if (svc) {
        s.setSelectedService(svc)
        const start = fromDay(draft.startDate)
        const now = new Date(); now.setHours(0, 0, 0, 0)
        if (start && start >= now) {
          s.setSelectedDate(start)
          if (draft.endDate) s.setCheckOutDate(fromDay(draft.endDate))
          if (draft.startTime) s.setSelectedTime(draft.startTime)
          // Volvió de entrar o registrarse: sigue en la confirmación
          if (draft.awaitingLogin && isAuthenticated && isOwner) {
            s.setStep(2)
            saveBookingDraft({ ...draft, awaitingLogin: false })
          }
        }
        return
      }
    }
    if (servicioElegido) {
      const svc = services.find((x) => x._id === servicioElegido)
      if (svc) s.setSelectedService(svc)
    }
  }, [sitterData, sitterId, servicioElegido, authLoading, isAuthenticated, isOwner])

  const mode = bookingModeForService(store.selectedService as any)
  const needsDateRange = mode === "date_range"
  const needsTime = mode === "single_datetime" || mode === "date_with_time_range"
  const step1Ready =
    !!store.selectedService &&
    !!store.selectedDate &&
    (!needsDateRange || (!!store.checkOutDate && store.checkOutDate > store.selectedDate)) &&
    (!needsTime || !!store.selectedTime)

  const draftFromStore = (awaitingLogin: boolean) => ({
    sitterId: sitterId!,
    serviceId: store.selectedService?._id,
    startDate: toDay(store.selectedDate),
    endDate: needsDateRange ? toDay(store.checkOutDate) : undefined,
    startTime: needsTime ? store.selectedTime : null,
    awaitingLogin,
  })

  const handleContinue = () => {
    if (!step1Ready || !sitterId) return
    if (!isAuthenticated) {
      saveBookingDraft(draftFromStore(true))
      navigate('/login', { state: { from: { pathname: `/book/${sitterId}` } } })
      return
    }
    if (!isOwner) {
      saveBookingDraft(draftFromStore(true))
      toast.info('Para reservar, activá el modo cliente en tu cuenta.')
      navigate('/become-owner')
      return
    }
    saveBookingDraft(draftFromStore(false))
    setStep(2)
    window.scrollTo(0, 0)
  }

  const handleSubmit = async () => {
    if (!userId || !sitterId) { navigate('/login', { state: { from: { pathname: `/book/${sitterId}` } } }); return }
    if (!store.selectedService || !store.selectedDate) { toast.error('Elegí el servicio y la fecha.'); setStep(1); return }
    const now = new Date(); now.setHours(0, 0, 0, 0)
    if (store.selectedDate < now) { toast.error('La fecha que elegiste ya pasó. Elegí otra.'); setStep(1); return }
    if (needsDateRange && !store.checkOutDate) { toast.error('Elegí las fechas de entrada y salida.'); setStep(1); return }
    if (needsTime && !store.selectedTime) { toast.error('Elegí un horario.'); setStep(1); return }
    if (store.selectedPets.length === 0) { toast.error('Elegí al menos una mascota.'); return }
    if (!store.termsAccepted) { toast.error('Aceptá los términos para confirmar.'); return }
    if (!store.paymentMethod) { toast.error('Elegí cómo vas a pagar.'); return }

    setIsSubmitting(true)
    try {
      const bookingId = await createBooking({
        sitterId: sitterId as Id<"users">,
        serviceId: store.selectedService._id,
        petIds: store.selectedPets,
        startDate: format(store.selectedDate, 'yyyy-MM-dd'),
        endDate: needsDateRange && store.checkOutDate ? format(store.checkOutDate, 'yyyy-MM-dd') : undefined,
        startTime: needsTime ? store.selectedTime! : undefined,
        serviceLocation: serviceLocationForService(store.selectedService as any),
        specialInstructions: store.specialInstructions || undefined,
        isRecurring: false,
        paymentMethod: store.paymentMethod as "mercadopago" | "cash" | "transfer" | undefined,
      })
      clearBookingDraft()

      if (store.paymentMethod === 'mercadopago') {
        const { initPoint } = await createMpPreference({ bookingId })
        reset()
        window.location.href = initPoint
      } else {
        reset()
        navigate(`/booking/success?id=${bookingId}`)
      }
    } catch (error) {
      // Los avisos para la persona llegan como ConvexError (un Error común llega como "Server Error")
      const def = 'No pudimos crear la reserva. Probá de nuevo.'
      toast.error(error instanceof ConvexError && typeof error.data === 'string' ? error.data : error instanceof Error && !/Server Error/.test(error.message) ? error.message.replace(/^[\s\S]*?Uncaught (Convex)?Error: /, '').split('\n')[0] || def : def)
    } finally {
      setIsSubmitting(false)
    }
  }

  if (authLoading || sitterData === undefined) {
    return <PawLoaderFullscreen message="Preparando tu reserva..." />
  }

  if (sitterData === null) {
    return (
      <div className="min-h-screen bg-pp-bg flex flex-col items-center justify-center p-6">
        <h1 className="text-xl font-bold text-pp-text mb-2">Cuidador no encontrado</h1>
        <p className="text-pp-muted mb-4 text-center">El cuidador que buscás no existe o no está disponible.</p>
        <Button onClick={() => navigate('/')} className="bg-pp-green hover:bg-pp-dark rounded-full">Volver al inicio</Button>
      </div>
    )
  }

  const hasActiveServices = sitterData.services?.some((s: any) => s.isEnabled) ?? false
  if (!hasActiveServices) {
    return (
      <div className="min-h-screen bg-pp-bg flex flex-col items-center justify-center p-6">
        <h1 className="text-xl font-bold text-pp-text mb-2">Servicios no disponibles</h1>
        <p className="text-pp-muted mb-4 text-center">Este cuidador todavía no configuró sus servicios. Probá con otro cuidador.</p>
        <Button onClick={() => navigate('/search')} className="bg-pp-green hover:bg-pp-dark rounded-full">Buscar cuidadores</Button>
      </div>
    )
  }

  // La pantalla 2 necesita sesión con modo cliente (p. ej. si cerró sesión en otra pestaña)
  const onConfirmStep = step === 2 && isAuthenticated && isOwner
  const busy = isSubmitting
  const canConfirm = store.selectedPets.length > 0 && store.termsAccepted && !!store.paymentMethod && !busy
  // Qué falta para poder confirmar, dicho arriba del botón (23/11, ítem 5, DUENO-6: antes quedaba gris sin explicar)
  const falta = [
    store.selectedPets.length === 0 && ((pets ?? []).length === 0 ? 'agregar a tu mascota' : 'elegir a tu mascota'),
    !store.termsAccepted && 'aceptar los términos',
    !store.paymentMethod && 'elegir cómo vas a pagar',
  ].filter(Boolean) as string[]
  const faltaTexto = falta.length > 1 ? `${falta.slice(0, -1).join(', ')} y ${falta[falta.length - 1]}` : falta[0]

  return (
    <div className="min-h-screen bg-pp-bg pb-44">
      {/* Header */}
      <header className="sticky top-0 z-10 bg-white/90 backdrop-blur-xl border-b border-black/5" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="max-w-lg mx-auto px-4 h-14 flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            className="rounded-full h-11 w-11 -ml-2"
            aria-label="Volver"
            onClick={() => (onConfirmStep ? setStep(1) : volver())}
          >
            <ChevronLeft className="w-5 h-5" />
          </Button>
          <h1 className="text-lg font-bold text-pp-text tracking-tight">
            {onConfirmStep ? 'Confirmar reserva' : 'Tu reserva'}
          </h1>
          <span className="ml-auto text-[13px] font-medium text-pp-muted">Paso {onConfirmStep ? 2 : 1} de 2</span>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 pt-6 space-y-8">
        {onConfirmStep ? (
          <>
            <PetSelection pets={pets ?? []} embedded preferidas={mascotasPrevias} />
            <BookingSummary embedded />
            <Checkout embedded onSubmit={handleSubmit} isSubmitting={isSubmitting} />
            <SiAlgoSaleMal />
          </>
        ) : (
          <>
            <ServiceSelection embedded />
            {store.selectedService && <DateTimeSelection key={store.selectedService._id} embedded />}
          </>
        )}
      </main>

      {/* Barra fija abajo, en la zona del pulgar */}
      <div
        className="fixed bottom-0 left-0 right-0 z-20 bg-white border-t border-black/5 px-4 pt-3"
        style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))", boxShadow: "0 -8px 24px rgba(4,36,28,0.06)" }}
      >
        <div className="max-w-lg mx-auto flex flex-col gap-2">
          <div className="flex items-baseline justify-between">
            <span className="text-[15px] font-medium text-pp-muted">{onConfirmStep ? 'Total' : store.selectedService ? 'Precio' : 'Elegí un servicio'}</span>
            {store.selectedService && (
              <span className="text-2xl font-bold text-pp-text tabular-nums tracking-tight">{formatPrice(store.totalPrice)}</span>
            )}
          </div>
          {onConfirmStep && !busy && falta.length > 0 && (
            <p className="text-center text-[13px] font-medium text-amber-700" role="status" data-qa="falta-para-confirmar">
              Para confirmar falta {faltaTexto}.
            </p>
          )}
          {onConfirmStep ? (
            <Button
              className="pp-btn-progress w-full h-14 rounded-full bg-pp-green hover:bg-pp-dark text-base font-bold shadow-lg shadow-pp-green/20 disabled:opacity-50"
              data-busy={busy}
              disabled={!canConfirm}
              onClick={handleSubmit}
            >
              {busy ? (
                <><Loader2 className="mr-2 w-5 h-5 animate-spin" />{store.paymentMethod === 'mercadopago' ? 'Abriendo Mercado Pago...' : 'Enviando...'}</>
              ) : store.paymentMethod === 'mercadopago' ? 'Pagar con Mercado Pago' : 'Confirmar reserva'}
            </Button>
          ) : (
            <>
              <Button
                className="w-full h-14 rounded-full bg-pp-green hover:bg-pp-dark text-base font-bold shadow-lg shadow-pp-green/20 disabled:opacity-50"
                disabled={!step1Ready}
                onClick={handleContinue}
              >
                Continuar
              </Button>
              {!isAuthenticated && (
                <p className="text-center text-[13px] text-pp-muted">
                  Para confirmar, entrás o creás tu cuenta. Lo que elegiste queda guardado.
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
