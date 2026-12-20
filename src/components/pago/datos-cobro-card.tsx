import { useEffect, useState } from 'react'
import { useMutation, useQuery } from 'convex/react'
import { Link } from 'react-router'
import { ConvexError } from 'convex/values'
import { Loader2, Wallet, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from 'sonner'
import { api } from '@convex/api'

export const REDES_USDT: { value: string; label: string }[] = [
  { value: 'TRC20', label: 'TRON (TRC20)' },
  { value: 'BEP20', label: 'BNB Chain (BEP20)' },
  { value: 'POLYGON', label: 'Polygon' },
  { value: 'ERC20', label: 'Ethereum (ERC20)' },
  { value: 'SOLANA', label: 'Solana' },
]
export const nombreRed = (r?: string | null) => REDES_USDT.find((x) => x.value === r)?.label ?? r ?? ''

type Datos = { alias: string; link: string; titular: string; usdt: string; usdtRed: string; efectivo: boolean }

/**
 * Cuidador: sus medios de pago (efectivo, alias/CBU/CVU, link de Mercado Pago, USDT).
 * El perfil público muestra solo cuáles acepta; los datos los ve el dueño cuando el cuidador acepta su reserva.
 */
export function DatosCobroCard() {
  const datos = useQuery(api.pagoDirecto.misDatosCobro) as Datos | null | undefined
  const guardar = useMutation(api.pagoDirecto.guardarDatosCobro)
  const [f, setF] = useState<Datos>({ alias: '', link: '', titular: '', usdt: '', usdtRed: 'TRC20', efectivo: true })
  const [guardando, setGuardando] = useState(false)
  const [cargado, setCargado] = useState(false)

  useEffect(() => {
    if (datos && !cargado) {
      setF(datos)
      setCargado(true)
    }
  }, [datos, cargado])

  if (!datos) return null // cargando, o todavía sin perfil de cuidador

  const set = (k: keyof Datos, v: string | boolean) => setF((x) => ({ ...x, [k]: v }))
  const tieneAlgo = !!(datos.alias || datos.link || datos.usdt)
  const cambio = (Object.keys(f) as (keyof Datos)[]).some((k) => f[k] !== datos[k])

  const onGuardar = async () => {
    if (!f.efectivo && !f.alias.trim() && !f.link.trim() && !f.usdt.trim()) {
      toast.error('Si no aceptás efectivo, cargá al menos un medio para que te paguen')
      return
    }
    setGuardando(true)
    try {
      const r = (await guardar(f)) as Datos
      setF(r)
      toast.success('Listo. Tus medios de pago ya figuran en tu perfil.')
    } catch (e) {
      toast.error(e instanceof ConvexError && typeof e.data === 'string' ? e.data : 'No se pudo guardar. Probá de nuevo.')
    } finally {
      setGuardando(false)
    }
  }

  const etiqueta = 'text-xs font-bold text-pp-text'
  return (
    <div className="rounded-2xl border border-pp-border/60 bg-white p-4 sm:p-5 space-y-4" data-qa="datos-cobro">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-[#009EE3]/10 flex items-center justify-center shrink-0">
          <Wallet className="w-5 h-5 text-[#009EE3]" />
        </div>
        <div className="min-w-0">
          <p className="font-bold text-pp-text">Medios de pago</p>
          <p className="text-xs text-pp-muted mt-0.5">
            Figuran en tu perfil. Cuando aceptás una reserva, el dueño ve tus datos, te paga y te manda el comprobante por la app.
          </p>
        </div>
        {tieneAlgo && !cambio && (
          <span className="ml-auto shrink-0 inline-flex items-center gap-1 text-[11px] font-bold text-pp-green bg-pp-green/10 rounded-full px-2 py-0.5">
            <Check className="w-3 h-3" /> Activo
          </span>
        )}
      </div>

      <div className="space-y-3">
        <label className="flex items-center gap-3 rounded-xl border border-pp-border/60 p-3 cursor-pointer">
          <input
            type="checkbox"
            checked={f.efectivo}
            onChange={(e) => set('efectivo', e.target.checked)}
            className="w-5 h-5 accent-[#0b6e4f]"
            data-qa="cobro-efectivo"
          />
          <span className="text-sm font-semibold text-pp-text">Acepto efectivo</span>
        </label>

        <label className="block">
          <span className={etiqueta}>Alias, CBU o CVU</span>
          <Input value={f.alias} onChange={(e) => set('alias', e.target.value)} placeholder="ej. luna.paseos.mp"
            autoCapitalize="none" autoCorrect="off" className="mt-1" data-qa="cobro-alias" />
        </label>

        <label className="block">
          <span className={etiqueta}>Link de pago de Mercado Pago</span>
          <Input value={f.link} onChange={(e) => set('link', e.target.value)} placeholder="ej. link.mercadopago.com.ar/lunapaseos"
            inputMode="url" autoCapitalize="none" autoCorrect="off" className="mt-1" data-qa="cobro-link" />
          <span className="block text-[11px] text-pp-muted mt-1">
            Lo sacás en la app de Mercado Pago: Cobrar &gt; Link de pago. Con el link te pueden pagar con tarjeta de crédito o débito, no solo por transferencia.
          </span>
        </label>

        <label className="block">
          <span className={etiqueta}>Nombre del titular de la cuenta</span>
          <Input value={f.titular} onChange={(e) => set('titular', e.target.value)} placeholder="Como figura en tu cuenta"
            className="mt-1" data-qa="cobro-titular" />
        </label>

        <div className="block">
          <span className={etiqueta}>USDT (opcional)</span>
          <div className="mt-1 grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-2">
            <select
              value={f.usdtRed}
              onChange={(e) => set('usdtRed', e.target.value)}
              className="h-9 rounded-md border border-input bg-transparent px-2 text-sm"
              aria-label="Red de USDT"
              data-qa="cobro-usdt-red"
            >
              {REDES_USDT.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
            <Input value={f.usdt} onChange={(e) => set('usdt', e.target.value)} placeholder="Tu dirección USDT"
              autoCapitalize="none" autoCorrect="off" spellCheck={false} className="font-mono text-xs" data-qa="cobro-usdt" />
          </div>
          <span className="block text-[11px] text-pp-muted mt-1">Revisá bien la red: si te mandan por otra red, la plata se pierde.</span>
        </div>
      </div>

      <Button onClick={onGuardar} disabled={guardando || !cambio}
        className="w-full bg-pp-green hover:bg-pp-dark rounded-xl font-bold" data-qa="cobro-guardar">
        {guardando ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Guardar'}
      </Button>
      <p className="text-[11px] text-pp-muted/80 text-center">PawPal no cobra comisión ni toca la plata: te pagan directo a vos.</p>
    </div>
  )
}

/** Cuidador, arriba de Reservas: si todavía no cargó cómo le pagan, un aviso con link a Ganancias. */
export function AvisoFaltanDatosCobro() {
  const datos = useQuery(api.pagoDirecto.misDatosCobro) as Datos | null | undefined
  if (!datos || datos.alias || datos.link || datos.usdt) return null
  return (
    <Link
      to="/sitter/earnings"
      className="flex items-center gap-3 rounded-2xl border border-[#009EE3]/30 bg-[#009EE3]/5 p-4"
      data-qa="aviso-datos-cobro"
    >
      <Wallet className="w-5 h-5 text-[#009EE3] shrink-0" />
      <span className="text-sm text-pp-text flex-1 min-w-0">
        <b>Cargá tus medios de pago</b> (alias, link de Mercado Pago o USDT) y los dueños te pagan desde la app.
      </span>
      <span className="text-sm font-bold text-[#009EE3] shrink-0">Cargar</span>
    </Link>
  )
}

const ETIQUETAS: Record<string, string> = {
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
  mercadopago: 'Mercado Pago (tarjeta)',
  usdt: 'USDT',
}

/** Perfil público del cuidador: qué medios acepta (nunca los datos). */
export function MediosDePagoPerfil({ metodos }: { metodos?: string[] | null }) {
  const lista = (metodos ?? []).filter((m) => ETIQUETAS[m])
  if (lista.length === 0) return null
  return (
    <div data-qa="perfil-medios-pago">
      <h4 className="text-xs font-bold text-pp-muted uppercase tracking-wider mb-3">Medios de pago</h4>
      <div className="flex flex-wrap gap-2">
        {lista.map((m) => (
          <span key={m} className="inline-flex items-center bg-white border border-pp-border/60 rounded-full px-3 py-1.5 text-sm font-medium text-pp-text">
            {ETIQUETAS[m]}
          </span>
        ))}
      </div>
      <p className="text-[11px] text-pp-muted mt-2">Le pagás directo al cuidador. PawPal no cobra comisión.</p>
    </div>
  )
}
