import { ChevronLeft, ChevronRight, Plus, PawPrint, Check, Dog, Cat, Info } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useBookingStore, Pet } from '@/stores/booking-store'
import { cn } from '@/lib/utils'
import { useNavigate } from 'react-router'
import { useEffect, useRef } from 'react'
import { Id } from '@convex/dataModel'
import { useFormatPriceIn } from '@/lib/currency-context'
import { currencyForCity } from '@/lib/cities'
import { acceptsDogSize } from '@/lib/services-config'
import { useCurrentUser } from '@/hooks/use-current-user'
import { MascotaRapida } from '@/components/owner/mascota-rapida'

const BOOKING_STATE_KEY = 'pawpal_booking_state'

interface PetSelectionProps {
  pets: Pet[]
  /** "Reservar de nuevo": las mascotas de la vez anterior vienen elegidas (23/11, ítem 10) */
  preferidas?: string[]
}

const PET_TYPE_LABELS: Record<string, string> = { dog: 'Perro', cat: 'Gato', other: 'Otro' }
const PET_SIZE_LABELS: Record<string, string> = { small: 'Pequeño', medium: 'Mediano', large: 'Grande' }

/** Por qué el cuidador no puede tomar esta mascota (lo mismo que controla el servidor). */
function petNotAccepted(profile: any, pet: Pet): string | null {
  if (!profile) return null
  if (pet.type === 'cat') return profile.acceptsCats === false ? 'No acepta gatos' : null
  if (pet.type === 'other') return (profile.acceptsOtherPets ?? profile.acceptsOther) === false ? 'No acepta este tipo de mascota' : null
  if (profile.acceptsDogs === false) return 'No acepta perros'
  if (pet.size && !acceptsDogSize(profile, pet.size)) return `No acepta perros ${PET_SIZE_LABELS[pet.size]?.toLowerCase()}s`
  return null
}

export function PetSelection({ pets, preferidas, embedded = false }: PetSelectionProps & { embedded?: boolean }) {
  const navigate = useNavigate()
  const { user } = useCurrentUser()
  const userId = ((user as any)?._id ?? null) as Id<"users"> | null
  const formatPrice = useFormatPriceIn(currencyForCity(useBookingStore((s) => s.sitter)?.user?.city))
  const {
    selectedPets, setSelectedPets,
    specialInstructions, setSpecialInstructions,
    setStep, additionalPetFeeDefault,
    selectedService,
  } = useBookingStore()
  const sitterProfile = useBookingStore((s) => s.sitter)?.profile
  const maxPets: number | undefined = (selectedService as any)?.maxPets ?? (sitterProfile as any)?.maxPetsPerBooking

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(BOOKING_STATE_KEY)
      if (saved) {
        const state = JSON.parse(saved)
        const store = useBookingStore.getState()
        if (state.selectedPets) store.setSelectedPets(state.selectedPets)
        if (state.specialInstructions) store.setSpecialInstructions(state.specialInstructions)
        sessionStorage.removeItem(BOOKING_STATE_KEY)
      }
    } catch {}
  }, [])

  const navigateToAddPet = () => {
    try {
      const store = useBookingStore.getState()
      sessionStorage.setItem(BOOKING_STATE_KEY, JSON.stringify({
        selectedPets: store.selectedPets,
        specialInstructions: store.specialInstructions,
        step: store.step,
      }))
    } catch {}
    navigate('/owner/pets')
  }

  const togglePet = (petId: Id<"pets">) => {
    if (selectedPets.includes(petId)) {
      setSelectedPets(selectedPets.filter(id => id !== petId))
    } else if (!maxPets || selectedPets.length < maxPets) {
      setSelectedPets([...selectedPets, petId])
    }
  }

  // Si cambió el cuidador o el servicio, sacar de la selección lo que ya no se puede reservar
  useEffect(() => {
    const allowed = selectedPets.filter((id) => {
      const pet = pets.find((p) => p._id === id)
      return pet && !petNotAccepted(sitterProfile, pet)
    }).slice(0, maxPets || undefined)
    if (allowed.length !== selectedPets.length) setSelectedPets(allowed)
  }, [pets, sitterProfile, maxPets, selectedPets, setSelectedPets])

  // Si tiene una sola mascota que el cuidador acepta, ya viene elegida (23/11, ítem 5, DUENO-6: el botón quedaba gris
  // sin decir por qué). Una sola vez, para no volver a marcarla si la saca.
  const autoElegida = useRef(false)
  useEffect(() => {
    if (autoElegida.current || pets.length === 0 || !sitterProfile) return
    autoElegida.current = true
    if (useBookingStore.getState().selectedPets.length > 0) return
    const aceptadas = pets.filter((p) => !petNotAccepted(sitterProfile, p))
    const previas = aceptadas.filter((p) => preferidas?.includes(p._id))
    const elegir = previas.length > 0 ? previas : aceptadas.length === 1 ? aceptadas : []
    if (elegir.length > 0) setSelectedPets(elegir.map((p) => p._id).slice(0, maxPets || undefined))
  }, [pets, sitterProfile, maxPets, preferidas, setSelectedPets])

  const perPetFee = (selectedService as any)?.additionalPetPrice ?? additionalPetFeeDefault

  return (
    <div className="space-y-6">
      <h2
        className="text-xl font-bold text-pp-text tracking-tight"
      >
        ¿Quiénes recibirán el cuidado?
      </h2>

      {pets.length === 0 ? (
        // Cargarla acá mismo, sin salir de la reserva (14/12, hilo "Captar dueños y que carguen su mascota"): antes este
        // botón llevaba a "Mis mascotas" y el dueño tenía que volver solo. Con nombre y tipo alcanza; al guardarla aparece
        // en la lista de abajo y, si el cuidador la acepta, ya queda elegida (efecto autoElegida).
        <div className="bg-white rounded-2xl border border-pp-border/60 p-5" data-qa="reserva-mascota-rapida">
          <div className="flex items-center gap-2 mb-1">
            <PawPrint className="w-5 h-5 text-pp-green" />
            <p className="font-semibold text-pp-text">¿Para quién es el cuidado?</p>
          </div>
          <p className="text-sm text-pp-muted mb-4">Cargá a tu mascota acá, te lleva 20 segundos. Lo demás lo completás después.</p>
          {userId ? (
            <MascotaRapida userId={userId} user={user} boton="Guardar y seguir" compacto />
          ) : null}
          <button type="button" onClick={navigateToAddPet} className="mt-3 inline-flex items-center text-sm font-semibold text-pp-green hover:underline">
            <Plus className="mr-1 w-4 h-4" /> Cargarla con todos los datos
          </button>
        </div>
      ) : (
        <>
          <div className="space-y-2.5">
            {pets.map((pet) => {
              const isSelected = selectedPets.includes(pet._id)
              const notAccepted = petNotAccepted(sitterProfile, pet)
              const PetIcon = pet.type === 'cat' ? Cat : Dog
              return (
                <button
                  key={pet._id}
                  onClick={() => togglePet(pet._id)}
                  disabled={!!notAccepted}
                  aria-pressed={isSelected}
                  className={cn(
                    "w-full flex items-center gap-4 p-4 rounded-2xl border-2 transition-all duration-200 text-left",
                    notAccepted
                      ? "border-pp-border/60 bg-white opacity-50 cursor-not-allowed"
                      : isSelected
                      ? "border-pp-green bg-pp-green/5"
                      : "border-pp-border/60 bg-white hover:border-pp-green/30"
                  )}
                >
                  {/* Avatar */}
                  <div className={cn(
                    "relative w-12 h-12 rounded-xl flex items-center justify-center shrink-0",
                    isSelected ? "bg-pp-green" : "bg-pp-bg"
                  )}>
                    {isSelected ? (
                      <Check className="w-5 h-5 text-white stroke-[3px]" />
                    ) : (
                      <PetIcon className={cn("w-5 h-5", pet.type === 'cat' ? "text-amber-500" : "text-pp-green")} />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="font-bold text-pp-text">{pet.name}</h4>
                    <p className="text-xs text-pp-muted mt-0.5">
                      {PET_TYPE_LABELS[pet.type] || pet.type}
                      {pet.breed && ` · ${pet.breed}`}
                      {` · ${PET_SIZE_LABELS[pet.size] || pet.size}`}
                    </p>
                    {notAccepted && <p className="text-xs text-amber-700 mt-0.5">{notAccepted}</p>}
                  </div>
                </button>
              )
            })}
          </div>

          <button
            onClick={navigateToAddPet}
            className="w-full flex items-center justify-center gap-2 p-4 rounded-2xl border-2 border-dashed border-pp-border hover:border-pp-green/40 hover:bg-pp-green/5 transition-colors text-pp-green font-semibold text-sm"
          >
            <Plus className="w-4 h-4" /> Agregar nueva mascota
          </button>

          {maxPets ? (
            <p className="text-xs text-pp-muted">
              Este servicio acepta hasta {maxPets} {maxPets === 1 ? 'mascota' : 'mascotas'} por reserva.
            </p>
          ) : null}
        </>
      )}

      {/* Special instructions */}
      <div className="space-y-2 pt-2">
        <Label htmlFor="instructions" className="text-sm font-bold text-pp-text">Instrucciones especiales</Label>
        <Textarea
          id="instructions"
          placeholder="Ej: Max necesita medicación a las 10, Luna es tímida con desconocidos..."
          className="min-h-[100px] rounded-xl border-pp-border/60 focus-visible:ring-pp-green"
          value={specialInstructions}
          onChange={(e) => setSpecialInstructions(e.target.value)}
        />
      </div>

      {/* Multi-pet fee notice */}
      {selectedPets.length > 1 && (
        <div className="flex items-start gap-2.5 p-3.5 bg-amber-50 rounded-xl border border-amber-100">
          <Info className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
          <p className="text-xs text-amber-800 leading-relaxed">
            Se aplicará un cargo de <strong>{formatPrice(perPetFee)}</strong> por cada mascota adicional ({selectedPets.length - 1} extra).
          </p>
        </div>
      )}

      {!embedded && (
        <div className="flex gap-3">
          <Button variant="outline" className="flex-1 h-12 font-bold rounded-xl border-pp-border/60" onClick={() => setStep(2)}>
            <ChevronLeft className="mr-2 w-5 h-5" /> Anterior
          </Button>
          <Button
            className="flex-1 h-12 font-bold bg-pp-green hover:bg-pp-dark rounded-xl shadow-sm"
            disabled={selectedPets.length === 0}
            onClick={() => setStep(4)}
          >
            Siguiente <ChevronRight className="ml-2 w-5 h-5" />
          </Button>
        </div>
      )}
    </div>
  )
}
