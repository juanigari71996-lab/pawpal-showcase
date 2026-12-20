import { create } from 'zustand'
import { Id, Doc } from '@convex/dataModel'
import { bookingModeForService } from '@/lib/services-config'

export type Service = Doc<"sitterServices">
export type Pet = Doc<"pets">

export type Sitter = {
  user: Doc<"users">
  profile: Doc<"sitterProfiles">
  services: Service[]
  availability: Doc<"availability">[]
}

interface BookingState {
  step: number
  sitter: Sitter | null
  selectedService: Service | null
  selectedDate: Date | undefined
  checkOutDate: Date | undefined
  nights: number
  selectedTime: string | null
  selectedPets: Id<"pets">[]
  specialInstructions: string
  paymentMethod: 'card' | 'cash' | 'mercadopago' | 'transfer' | null
  termsAccepted: boolean

  // Platform fee settings (loaded from DB)
  platformFeePercent: number
  additionalPetFeeDefault: number

  // Calculated prices
  basePrice: number
  additionalPetFee: number
  platformFee: number
  totalPrice: number

  // Actions
  setStep: (step: number) => void
  setSitter: (sitter: Sitter) => void
  setSelectedService: (service: Service | null) => void
  setSelectedDate: (date: Date | undefined) => void
  setCheckOutDate: (date: Date | undefined) => void
  setSelectedTime: (time: string | null) => void
  setSelectedPets: (petIds: Id<"pets">[]) => void
  setSpecialInstructions: (instructions: string) => void
  setPlatformSettings: (settings: { platformFeePercent: number; additionalPetFeeDefault: number }) => void
  setPaymentMethod: (method: 'card' | 'cash' | 'mercadopago' | 'transfer' | null) => void
  setTermsAccepted: (v: boolean) => void
  calculatePrices: () => void
  reset: () => void
}

export const useBookingStore = create<BookingState>((set, get) => ({
  step: 1,
  sitter: null,
  selectedService: null,
  selectedDate: undefined,
  checkOutDate: undefined,
  nights: 1,
  selectedTime: null,
  selectedPets: [],
  specialInstructions: '',
  paymentMethod: null,
  termsAccepted: false,
  platformFeePercent: 0,
  additionalPetFeeDefault: 500,
  basePrice: 0,
  additionalPetFee: 0,
  platformFee: 0,
  totalPrice: 0,

  setStep: (step) => set({ step }),
  setSitter: (sitter) => set({ sitter }),

  setSelectedService: (selectedService) => {
    set({ selectedService })
    get().calculatePrices()
  },

  setSelectedDate: (selectedDate) => {
    set({ selectedDate })
    get().calculatePrices()
  },

  setCheckOutDate: (checkOutDate) => {
    set({ checkOutDate })
    get().calculatePrices()
  },

  setSelectedTime: (selectedTime) => set({ selectedTime }),

  setSelectedPets: (selectedPets) => {
    set({ selectedPets })
    get().calculatePrices()
  },

  setSpecialInstructions: (specialInstructions) => set({ specialInstructions }),
  setPlatformSettings: (settings) => {
    set({ platformFeePercent: settings.platformFeePercent, additionalPetFeeDefault: settings.additionalPetFeeDefault })
    get().calculatePrices()
  },
  setPaymentMethod: (paymentMethod) => set({ paymentMethod }),
  setTermsAccepted: (termsAccepted) => set({ termsAccepted }),

  calculatePrices: () => {
    const { selectedService, selectedPets, selectedDate, checkOutDate, platformFeePercent, additionalPetFeeDefault } = get()
    if (!selectedService) {
      set({ basePrice: 0, additionalPetFee: 0, platformFee: 0, totalPrice: 0, nights: 1 })
      return
    }

    // Services booked by night (guardería por noche / a domicilio) charge every night
    const isNightly = bookingModeForService(selectedService as any) === "date_range"
    const pricePerNight = (selectedService as any).basePrice ?? (selectedService as any).price ?? 0

    let nights = 1
    if (isNightly && selectedDate && checkOutDate) {
      const diff = Math.round(
        (checkOutDate.getTime() - selectedDate.getTime()) / (1000 * 60 * 60 * 24)
      )
      nights = Math.max(1, diff)
    }

    const basePrice = isNightly ? pricePerNight * nights : pricePerNight
    const additionalPets = Math.max(0, selectedPets.length - 1)
    // Use service-specific additional pet price if available, fallback to platform default
    const perPetFee = (selectedService as any).additionalPetPrice ?? additionalPetFeeDefault
    const additionalPetFee = additionalPets * perPetFee
    const subtotal = basePrice + additionalPetFee
    const platformFee = Math.round(subtotal * (platformFeePercent / 100))
    const totalPrice = subtotal + platformFee

    set({ basePrice, additionalPetFee, platformFee, totalPrice, nights })
  },

  reset: () => set({
    step: 1,
    sitter: null,
    selectedService: null,
    selectedDate: undefined,
    checkOutDate: undefined,
    nights: 1,
    selectedTime: null,
    selectedPets: [],
    specialInstructions: '',
    paymentMethod: null,
    termsAccepted: false,
    basePrice: 0,
    additionalPetFee: 0,
    platformFee: 0,
    totalPrice: 0,
  }),
}))
