import { useState, useMemo } from 'react'
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Clock, Moon, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { useBookingStore } from '@/stores/booking-store'
import { useFormatPriceIn } from '@/lib/currency-context'
import { currencyForCity } from '@/lib/cities'
import { cn } from '@/lib/utils'
import { format, addDays, getDay, differenceInDays } from 'date-fns'
import { es } from 'date-fns/locale'
import type { DateRange } from 'react-day-picker'
import { bookingModeForService, type BookingMode } from '@/lib/services-config'

// Generate time slots from availability
function generateTimeSlots(startTime: string, endTime: string): string[] {
  const slots: string[] = []
  const [startHour, startMin] = startTime.split(':').map(Number)
  const [endHour, endMin] = endTime.split(':').map(Number)

  let currentHour = startHour
  let currentMin = startMin

  while (currentHour < endHour || (currentHour === endHour && currentMin < endMin)) {
    slots.push(`${currentHour.toString().padStart(2, '0')}:${currentMin.toString().padStart(2, '0')}`)
    currentMin += 30
    if (currentMin >= 60) {
      currentMin = 0
      currentHour++
    }
  }

  return slots
}

export function DateTimeSelection({ embedded = false }: { embedded?: boolean } = {}) {
  const {
    sitter,
    selectedService,
    selectedDate,
    setSelectedDate,
    checkOutDate,
    setCheckOutDate,
    selectedTime,
    setSelectedTime,
    setStep,
  } = useBookingStore()

  const formatPrice = useFormatPriceIn(currencyForCity(sitter?.user?.city))
  const [month, setMonth] = useState<Date>(new Date())
  const [rangeError, setRangeError] = useState<string | null>(null)

  if (!sitter) return null

  // The modality the sitter offers (e.g. guardería "Por día" vs "Por noche") decides what we ask
  const bookingMode: BookingMode = bookingModeForService(selectedService as any)
  const isDateRange = bookingMode === "date_range"
  const isFullDay = bookingMode === "full_day"

  // Blocked dates from sitter's specific date overrides
  const blockedDateStrings = useMemo(() => {
    return new Set(
      sitter.availability
        .filter((s: any) => !s.isRecurring && s.isAvailable === false && s.specificDate)
        .map((s: any) => s.specificDate as string)
    )
  }, [sitter.availability])

  // Build availability map: dayOfWeek -> time slots (for non-boarding)
  const availabilityByDay = useMemo(() => {
    const map: Record<number, string[]> = {}
    for (const slot of sitter.availability) {
      if ((slot as any).isAvailable === false) continue // skip blocked dates
      const slots = generateTimeSlots(slot.startTime, slot.endTime)
      if (!map[slot.dayOfWeek]) {
        map[slot.dayOfWeek] = []
      }
      map[slot.dayOfWeek].push(...slots)
    }
    for (const day in map) {
      map[day] = [...new Set(map[day])].sort()
    }
    return map
  }, [sitter.availability])

  // Available dates for regular services (next 60 days, filtered by day-of-week availability)
  const availableDates = useMemo(() => {
    const dates: string[] = []
    const today = new Date()
    for (let i = 1; i <= 60; i++) {
      const date = addDays(today, i)
      const dayOfWeek = getDay(date)
      if (availabilityByDay[dayOfWeek] && availabilityByDay[dayOfWeek].length > 0) {
        dates.push(format(date, 'yyyy-MM-dd'))
      }
    }
    return dates
  }, [availabilityByDay])

  // Available times for selected date (non-boarding)
  const availableTimes = useMemo(() => {
    if (!selectedDate) return []
    const dayOfWeek = getDay(selectedDate)
    return availabilityByDay[dayOfWeek] || []
  }, [selectedDate, availabilityByDay])

  const today = useMemo(() => {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    return d
  }, [])

  // Disable logic for regular services
  const isDateDisabled = (date: Date) => {
    const dateStr = format(date, 'yyyy-MM-dd')
    return !availableDates.includes(dateStr) || date <= today
  }

  // Disable logic for boarding (only past + specifically blocked)
  const isBoardingDateDisabled = (date: Date) => {
    if (date <= today) return true
    return blockedDateStrings.has(format(date, 'yyyy-MM-dd'))
  }

  // Check if any date in a range is blocked
  const rangeContainsBlockedDate = (from: Date, to: Date): string | null => {
    let cursor = new Date(from)
    while (cursor < to) {
      const str = format(cursor, 'yyyy-MM-dd')
      if (blockedDateStrings.has(str)) {
        return `El cuidador no está disponible el ${format(cursor, "d 'de' MMMM", { locale: es })}`
      }
      cursor = addDays(cursor, 1)
    }
    return null
  }

  const handleRangeSelect = (range: DateRange | undefined) => {
    setRangeError(null)
    const from = range?.from
    const to = range?.to

    setSelectedDate(from)
    setCheckOutDate(undefined)

    if (from && to) {
      const error = rangeContainsBlockedDate(from, to)
      if (error) {
        setRangeError(error)
        return
      }
      setCheckOutDate(to)
    }
  }

  const nights = selectedDate && checkOutDate
    ? Math.max(1, differenceInDays(checkOutDate, selectedDate))
    : 0

  const pricePerNight = (selectedService as any)?.basePrice ?? (selectedService as any)?.price ?? 0

  // ─── DATE RANGE FLOW (boarding, home_care) ─────────────────────────────────
  if (isDateRange) {
    const rangeLabel = selectedDate && checkOutDate
      ? `${format(selectedDate, "d MMM", { locale: es })} → ${format(checkOutDate, "d MMM", { locale: es })} · ${nights} noche${nights !== 1 ? "s" : ""}`
      : selectedDate
        ? `Check-in: ${format(selectedDate, "d MMM", { locale: es })} — seleccioná el check-out`
        : "Seleccioná las fechas de estadía"

    return (
      <div className="space-y-6">
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-gray-900">¿Cuándo lo necesitás?</h2>

          {/* Nights summary pill */}
          {selectedDate && checkOutDate && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-pp-mint border border-pp-green/20">
              <Moon className="w-4 h-4 text-pp-green shrink-0" />
              <div className="text-sm font-semibold text-pp-green">
                {nights} noche{nights !== 1 ? "s" : ""}
                {pricePerNight > 0 && (
                  <span className="font-normal text-pp-green/80">
                    {" "}× {formatPrice(pricePerNight)}/noche = {formatPrice(pricePerNight * nights)}
                  </span>
                )}
              </div>
            </div>
          )}

          <div className="border rounded-xl p-4 bg-white shadow-sm">
            <div className="flex items-center gap-2 mb-4 text-pp-green font-bold">
              <CalendarIcon className="w-5 h-5" />
              <span className="text-sm">{rangeLabel}</span>
            </div>

            <Calendar
              mode="range"
              selected={{
                from: selectedDate,
                to: checkOutDate,
              }}
              onSelect={handleRangeSelect}
              disabled={isBoardingDateDisabled}
              className="rounded-md border-none"
              locale={es}
              month={month}
              onMonthChange={setMonth}
              modifiersClassNames={{
                range_start: "bg-pp-green text-white rounded-l-full",
                range_end: "bg-pp-green text-white rounded-r-full",
                range_middle: "bg-pp-mint text-pp-green",
              }}
            />
          </div>

          {rangeError && (
            <p className="text-sm text-rose-600 flex items-center gap-1.5 px-1">
              <span>⚠</span> {rangeError}
            </p>
          )}

          {blockedDateStrings.size > 0 && (
            <p className="text-xs text-gray-400 px-1">
              Las fechas en gris están bloqueadas por el cuidador.
            </p>
          )}
        </div>

        {!embedded && (
          <div className="flex gap-4">
            <Button
              variant="outline"
              className="flex-1 h-12 font-bold"
              onClick={() => setStep(1)}
            >
              <ChevronLeft className="mr-2 w-5 h-5" />
              Anterior
            </Button>
            <Button
              className="flex-1 h-12 font-bold bg-pp-green hover:bg-pp-dark text-white"
              disabled={!selectedDate || !checkOutDate || !!rangeError}
              onClick={() => setStep(3)}
            >
              Siguiente
              <ChevronRight className="ml-2 w-5 h-5" />
            </Button>
          </div>
        )}
      </div>
    )
  }

  // ─── FULL DAY FLOW (no time picker, just date) ────────────────────────────
  if (isFullDay) {
    return (
      <div className="space-y-6">
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-gray-900">¿Qué día lo necesitás?</h2>

          <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200">
            <Sun className="w-4 h-4 text-amber-600 shrink-0" />
            <p className="text-sm text-amber-800">
              Este servicio se reserva por día. Solo elegí la fecha.
            </p>
          </div>

          <div className="border rounded-xl p-4 bg-white shadow-sm">
            <Calendar
              mode="single"
              selected={selectedDate}
              onSelect={setSelectedDate}
              disabled={isBoardingDateDisabled}
              className="rounded-md border-none"
              locale={es}
              month={month}
              onMonthChange={setMonth}
            />
          </div>

          {selectedDate && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-pp-mint border border-pp-green/20">
              <CalendarIcon className="w-4 h-4 text-pp-green shrink-0" />
              <span className="text-sm font-semibold text-pp-green">
                {format(selectedDate, "EEEE d 'de' MMMM", { locale: es })} — por día
              </span>
            </div>
          )}
        </div>

        {!embedded && (
          <div className="flex gap-4">
            <Button variant="outline" className="flex-1 h-12 font-bold" onClick={() => setStep(1)}>
              <ChevronLeft className="mr-2 w-5 h-5" /> Anterior
            </Button>
            <Button
              className="flex-1 h-12 font-bold bg-pp-green hover:bg-pp-dark text-white"
              disabled={!selectedDate}
              onClick={() => setStep(3)}
            >
              Siguiente <ChevronRight className="ml-2 w-5 h-5" />
            </Button>
          </div>
        )}
      </div>
    )
  }

  // ─── REGULAR SERVICE FLOW (single_datetime + date_with_time_range) ────────
  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <h2 className="text-xl font-bold text-gray-900">¿Cuándo lo necesitás?</h2>

        <div className="border rounded-xl p-4 bg-white shadow-sm">
          <div className="flex items-center gap-2 mb-4 text-pp-green font-bold">
            <CalendarIcon className="w-5 h-5" />
            <span>Elegí una fecha</span>
          </div>
          {availableDates.length === 0 ? (
            <p className="text-gray-500 text-center py-8">
              Este cuidador no tiene disponibilidad configurada.
            </p>
          ) : (
            <Calendar
              mode="single"
              selected={selectedDate}
              onSelect={setSelectedDate}
              disabled={isDateDisabled}
              className="rounded-md border-none"
              locale={es}
              month={month}
              onMonthChange={setMonth}
            />
          )}
        </div>

        {selectedDate && (
          <div className="space-y-4 animate-in fade-in slide-in-from-top-2">
            <div className="flex items-center gap-2 text-pp-green font-bold">
              <Clock className="w-5 h-5" />
              <span>Horarios disponibles</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {availableTimes.length > 0 ? (
                availableTimes.map((time: string) => (
                  <Button
                    key={time}
                    variant={selectedTime === time ? 'default' : 'outline'}
                    className={cn(
                      "h-10 font-medium transition-all",
                      selectedTime === time
                        ? "bg-pp-green text-white border-pp-green"
                        : "hover:border-pp-green hover:text-pp-green"
                    )}
                    onClick={() => setSelectedTime(time)}
                  >
                    {time}
                  </Button>
                ))
              ) : (
                <p className="col-span-3 text-center py-4 text-gray-500 text-sm">
                  No hay horarios disponibles para esta fecha.
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {!embedded && (
        <div className="flex gap-4">
          <Button
            variant="outline"
            className="flex-1 h-12 font-bold"
            onClick={() => setStep(1)}
          >
            <ChevronLeft className="mr-2 w-5 h-5" />
            Anterior
          </Button>
          <Button
            className="flex-1 h-12 font-bold bg-pp-green hover:bg-pp-dark text-white"
            disabled={!selectedDate || !selectedTime}
            onClick={() => setStep(3)}
          >
            Siguiente
            <ChevronRight className="ml-2 w-5 h-5" />
          </Button>
        </div>
      )}
    </div>
  )
}
