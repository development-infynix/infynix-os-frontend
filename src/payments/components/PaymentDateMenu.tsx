import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/Button'
import { MonthCalendar } from '@/components/MonthCalendar'
import { addMonths, formatMonth, monthOf } from '@/lib/calendar'

const shortDay = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' })
const formatShort = (day: string) => shortDay.format(new Date(`${day}T00:00:00Z`))

const localToday = () => {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

/**
 * The ledger's date: a calendar button beside the filter, dropping down a
 * month calendar. Picking a day shows the payments made that day; the button
 * then shows the date, and Any date clears it.
 */
export function PaymentDateMenu({ value, onChange }: { value: string | null; onChange: (day: string | null) => void }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const today = localToday()
  const [month, setMonth] = useState(monthOf(value ?? today))

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const pick = (day: string | null) => {
    onChange(day)
    setOpen(false)
  }

  const step =
    'flex h-full w-8 items-center justify-center text-ink-2 transition-colors hover:bg-surface-hover hover:text-ink'

  return (
    <div ref={ref} className="relative">
      <Button
        variant="secondary"
        onClick={() => {
          if (!open) setMonth(monthOf(value ?? today))
          setOpen((current) => !current)
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={value ? `Payments on ${formatShort(value)}: change date` : 'Show payments on a date'}
        title={value ? `Payments on ${formatShort(value)}` : 'Payments on a date'}
        className={value ? 'gap-1.5 px-2.5! tabular-nums' : 'w-9 px-0!'}
      >
        <CalendarDays size={16} strokeWidth={2} aria-hidden className={value ? 'text-secondary-text' : ''} />
        {value && <span className="text-label font-medium text-ink">{formatShort(value)}</span>}
      </Button>
      {open && (
        <div
          role="dialog"
          aria-label="Payments on a date"
          className="absolute right-0 z-20 mt-1 flex w-80 flex-col gap-2.5 rounded-lg bg-surface p-3 shadow-dialog"
        >
          <div className="btn btn-secondary h-8 gap-0 self-center overflow-hidden p-0 hover:filter-none">
            <button type="button" onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month" className={step}>
              <ChevronLeft size={15} strokeWidth={2} aria-hidden />
            </button>
            <span aria-hidden className="h-3.5 w-px shrink-0 bg-line-strong" />
            <span aria-live="polite" className="min-w-[8rem] px-2 text-center text-label font-semibold text-ink tabular-nums">
              {formatMonth(month)}
            </span>
            <span aria-hidden className="h-3.5 w-px shrink-0 bg-line-strong" />
            <button type="button" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month" className={step}>
              <ChevronRight size={15} strokeWidth={2} aria-hidden />
            </button>
          </div>
          <MonthCalendar
            compact
            month={month}
            selected={value ?? ''}
            today={today}
            onSelect={(day) => {
              // Arrow keys may walk into the next month: follow them.
              if (monthOf(day) !== month) setMonth(monthOf(day))
              pick(day)
            }}
            className="shadow-none ring-1 ring-line"
          />
          <div className="flex items-center justify-between border-t border-line pt-2.5">
            <Button size="sm" variant="secondary" disabled={!value} onClick={() => pick(null)}>
              Any date
            </Button>
            <Button size="sm" variant="secondary" onClick={() => pick(today)}>
              Today
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
