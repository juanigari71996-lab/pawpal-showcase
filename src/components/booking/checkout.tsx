import { useState, useEffect } from 'react'
import { Link } from 'react-router'
import { ChevronLeft, Banknote, Check, Loader2, Smartphone } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useBookingStore } from '@/stores/booking-store'
import { useFormatPriceIn } from '@/lib/currency-context'
import { currencyForCity } from '@/lib/cities'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

interface CheckoutProps {
  onSubmit: () => Promise<void>
  isSubmitting?: boolean
  /** Dentro de la pantalla única de confirmación: sin título, sin total ni botones propios */
  embedded?: boolean
}

export function Checkout({ onSubmit, isSubmitting, embedded = false }: CheckoutProps) {
  const { selectedService, totalPrice, paymentMethod, setPaymentMethod, setStep, sitter } = useBookingStore()
  const formatPrice = useFormatPriceIn(currencyForCity(sitter?.user?.city))
  const [isProcessing, setIsProcessing] = useState(false)

  const sitterHasMp = !!(sitter?.profile as any)?.mpConnected
  // El cuidador cargó alias o link de MP: el dueño le paga desde Mis reservas y adjunta el comprobante
  const sitterTransfer = !!(sitter?.profile as any)?.aceptaTransferencia
  // Sin dato = acepta efectivo. Solo se esconde si el cuidador lo apagó y tiene otro medio.
  const sitterCash = (sitter?.profile as any)?.aceptaEfectivo !== false || !sitterTransfer
  const metodos: string[] = (sitter?.profile as any)?.metodosDePago ?? []
  const medios = [
    metodos.includes('mercadopago') && 'tarjeta',
    metodos.includes('transferencia') && 'transferencia',
    metodos.includes('usdt') && 'USDT',
  ].filter(Boolean) as string[]
  const mediosTexto = medios.length > 1 ? `${medios.slice(0, -1).join(', ')} o ${medios[medios.length - 1]}` : medios[0] ?? ''

  // Elige solo un método que este cuidador acepta (transferencia primero si la tiene)
  useEffect(() => {
    const ok =
      (paymentMethod === 'cash' && sitterCash) ||
      (paymentMethod === 'mercadopago' && sitterHasMp) ||
      (paymentMethod === 'transfer' && sitterTransfer)
    if (!ok) setPaymentMethod(sitterTransfer ? 'transfer' : 'cash')
  }, [sitterHasMp, sitterTransfer, sitterCash, paymentMethod, setPaymentMethod])

  if (!selectedService) return null

  const handleConfirm = async () => {
    if (!paymentMethod) { toast.error('Por favor seleccioná un método de pago'); return }
    setIsProcessing(true)
    try { await onSubmit() } catch (e) { toast.error(e instanceof Error ? e.message : 'Error al procesar la reserva') } finally { setIsProcessing(false) }
  }

  const busy = isProcessing || !!isSubmitting

  return (
    <div className="space-y-6">
      {!embedded && (<>
      <h2
        className="text-xl font-bold text-pp-text tracking-tight"
      >
        Confirmar reserva
      </h2>

      {/* Total card */}
      <div className="bg-gradient-to-r from-pp-green to-emerald-700 rounded-2xl p-5 text-white">
        <p className="text-sm text-white/60 mb-0.5">Total</p>
        <p className="text-3xl font-black">{formatPrice(totalPrice)}</p>
        {paymentMethod === 'cash' && (
          <p className="mt-2 text-white/60 text-xs">Se lo pagás directo al cuidador.</p>
        )}
        {paymentMethod === 'transfer' && (
          <p className="mt-2 text-white/60 text-xs">Cuando acepte, le pagás desde Mis reservas y le mandás el comprobante.</p>
        )}
      </div>

      </>)}

      {/* Payment method */}
      <div className="space-y-3">
        <p className="text-sm font-bold text-pp-text">Método de pago</p>

        {sitterHasMp && (
          <button
            onClick={() => setPaymentMethod('mercadopago')}
            className={cn(
              "w-full flex items-center gap-4 p-4 rounded-2xl border-2 transition-all duration-200 text-left",
              paymentMethod === 'mercadopago'
                ? "border-pp-green bg-pp-green/5"
                : "border-pp-border/60 bg-white hover:border-pp-green/30"
            )}
          >
            <div className="w-12 h-12 rounded-xl bg-[#009EE3]/10 flex items-center justify-center shrink-0">
              <span className="text-[#009EE3] font-black text-lg">MP</span>
            </div>
            <div className="flex-1">
              <p className="font-bold text-pp-text">Mercado Pago</p>
              <p className="text-xs text-pp-muted mt-0.5">Tarjeta, saldo MP, cuotas sin interés</p>
            </div>
            {paymentMethod === 'mercadopago' && (
              <div className="w-6 h-6 rounded-full bg-pp-green flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5 text-white stroke-[3px]" />
              </div>
            )}
          </button>
        )}

        {sitterTransfer && (
          <button
            onClick={() => setPaymentMethod('transfer')}
            data-qa="metodo-transfer"
            className={cn(
              "w-full flex items-center gap-4 p-4 rounded-2xl border-2 transition-all duration-200 text-left",
              paymentMethod === 'transfer'
                ? "border-pp-green bg-pp-green/5"
                : "border-pp-border/60 bg-white hover:border-pp-green/30"
            )}
          >
            <div className="w-12 h-12 rounded-xl bg-[#009EE3]/10 flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5 text-[#009EE3]" />
            </div>
            <div className="flex-1">
              <p className="font-bold text-pp-text">Pagar desde la app</p>
              <p className="text-xs text-pp-muted mt-0.5">{mediosTexto ? `${mediosTexto.charAt(0).toUpperCase()}${mediosTexto.slice(1)}. ` : ''}Cuando acepte, pagás y le mandás el comprobante</p>
            </div>
            {paymentMethod === 'transfer' && (
              <div className="w-6 h-6 rounded-full bg-pp-green flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5 text-white stroke-[3px]" />
              </div>
            )}
          </button>
        )}

        {sitterCash && (
        <button
          onClick={() => setPaymentMethod('cash')}
          className={cn(
            "w-full flex items-center gap-4 p-4 rounded-2xl border-2 transition-all duration-200 text-left",
            paymentMethod === 'cash'
              ? "border-pp-green bg-pp-green/5"
              : "border-pp-border/60 bg-white hover:border-pp-green/30"
          )}
        >
          <div className="w-12 h-12 rounded-xl bg-amber-50 flex items-center justify-center shrink-0">
            <Banknote className="w-5 h-5 text-amber-600" />
          </div>
          <div className="flex-1">
            <p className="font-bold text-pp-text">Efectivo</p>
            <p className="text-xs text-pp-muted mt-0.5">Le pagás directo al cuidador</p>
          </div>
          {paymentMethod === 'cash' && (
            <div className="w-6 h-6 rounded-full bg-pp-green flex items-center justify-center shrink-0">
              <Check className="w-3.5 h-3.5 text-white stroke-[3px]" />
            </div>
          )}
        </button>
        )}
      </div>

      {!embedded && (<>
      {/* CTA */}
      <Button
        className="pp-btn-progress w-full h-14 font-bold bg-pp-green hover:bg-pp-dark rounded-xl text-base shadow-lg shadow-pp-green/15 disabled:opacity-50"
        data-busy={busy}
        disabled={!paymentMethod || busy}
        onClick={handleConfirm}
      >
        {busy ? (
          <><Loader2 className="mr-2 w-5 h-5 animate-spin" />
            {paymentMethod === 'mercadopago' ? 'Redirigiendo a Mercado Pago...' : 'Procesando...'}
          </>
        ) : paymentMethod === 'mercadopago' ? 'Pagar con Mercado Pago' : 'Confirmar reserva'}
      </Button>

      <Button
        variant="ghost"
        className="w-full text-pp-muted font-medium rounded-xl"
        onClick={() => setStep(4)}
        disabled={busy}
      >
        <ChevronLeft className="mr-2 w-4 h-4" /> Volver al resumen
      </Button>

      </>)}

      {/* Cancellation note */}
      <p className="text-center text-xs text-pp-muted/60 px-4">
        Podés cancelar la solicitud desde Mis reservas mientras no haya empezado el servicio. Si ya pagaste algo, la devolución la acordás con el cuidador.{' '}
        <Link to="/cancellation-policy" className="underline hover:text-pp-green">Política de cancelación</Link>
      </p>
    </div>
  )
}
