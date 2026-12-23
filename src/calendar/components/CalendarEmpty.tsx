import { ChevronRight, Plus, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '@/components/Button'
import { IllustrationButton } from '@/components/IllustrationButton'
import { TYPE_LABEL, type CalendarEventType } from '../api'
import { TYPE_ICON } from '../lib/type-icon'

interface CalendarEmptyProps {
  /** What the viewer can create; the first one is what the drawing starts. */
  types: CalendarEventType[]
  onCreate: (type: CalendarEventType) => void
}

const DRAWING_LABEL: Record<CalendarEventType, string> = {
  meeting: 'Schedule a meeting on this day',
  announcement: 'Post an announcement on this day',
  task: 'Create a task on this day',
  followup: 'Schedule a follow-up on this day',
}

/** What each type is, under its name in the chooser. */
const TYPE_HINT: Record<CalendarEventType, string> = {
  meeting: 'Invite people to meet, in person or online',
  announcement: 'Tell everyone something on this day',
  task: 'Give someone work with a deadline',
  followup: 'Call or visit a client about their deal',
}

/**
 * A day with nothing on it. Drawn rather than written, like the clients and
 * reports empty states: the drawing itself schedules something on this day,
 * and Create below offers each type, like New event at the top.
 */
export function CalendarEmpty({ types, onCreate }: CalendarEmptyProps) {
  // Meetings first when the role can schedule them; the drawing starts the first type.
  const ordered = types.includes('meeting') ? ['meeting' as const, ...types.filter((t) => t !== 'meeting')] : types
  const first = ordered[0]
  // Create opens a chooser over the whole panel (not a small menu): the empty day has the room.
  const [choosing, setChoosing] = useState(false)
  return (
    <div className="relative grid flex-1 place-items-center px-5 py-8 text-center">
      <div className="max-w-xs">
        <IllustrationButton
          label={first ? DRAWING_LABEL[first] : ''}
          onClick={first ? () => onCreate(first) : undefined}
        >
          <CalendarIllustration />
        </IllustrationButton>
        <h3 className="mt-4 text-title font-semibold tracking-title text-ink">Nothing scheduled</h3>
        <p className="mx-auto mt-1.5 max-w-[30ch] text-body text-ink-2">
          {first
            ? 'This day is free. Add something and it will show up here for everyone it’s meant for.'
            : 'This day is free.'}
        </p>
        {first && (
          <div className="mt-4">
            {ordered.length === 1 ? (
              <Button variant="primary" onClick={() => onCreate(first)}>
                <Plus size={16} strokeWidth={2} aria-hidden />
                Create {TYPE_LABEL[first].toLowerCase()}
              </Button>
            ) : (
              <Button variant="primary" onClick={() => setChoosing(true)} aria-haspopup="dialog" aria-expanded={choosing}>
                <Plus size={16} strokeWidth={2} aria-hidden />
                Create
              </Button>
            )}
          </div>
        )}
      </div>
      {choosing && (
        <TypeChooser
          types={ordered}
          onPick={(type) => {
            setChoosing(false)
            onCreate(type)
          }}
          onClose={() => setChoosing(false)}
        />
      )}
    </div>
  )
}

/**
 * The types to create, as large rows filling the events panel. Escape, ✕ or a
 * click on the backdrop closes it; focus starts on the first choice.
 */
function TypeChooser({
  types,
  onPick,
  onClose,
}: {
  types: CalendarEventType[]
  onPick: (type: CalendarEventType) => void
  onClose: () => void
}) {
  const headingId = useId()
  const firstRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    firstRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      role="dialog"
      aria-labelledby={headingId}
      onClick={(event) => event.target === event.currentTarget && onClose()}
      className="absolute inset-0 z-10 flex flex-col transition-opacity duration-enter ease-out-expo starting:opacity-0 bg-canvas/95 px-4 py-4 text-left backdrop-blur-sm"
    >
      <div className="flex items-center gap-2">
        <h3 id={headingId} className="flex-1 text-title font-semibold tracking-title text-ink">
          What do you want to add?
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-md text-ink-3 hover:bg-surface-hover hover:text-ink"
        >
          <X size={18} strokeWidth={1.9} aria-hidden />
        </button>
      </div>
      <ul className="mt-4 flex flex-col gap-2.5">
        {types.map((type, index) => {
          const Icon = TYPE_ICON[type]
          return (
            <li key={type}>
              <button
                ref={index === 0 ? firstRef : undefined}
                type="button"
                onClick={() => onPick(type)}
                className="group flex w-full cursor-pointer items-center gap-3.5 rounded-lg bg-surface px-4 py-3.5 text-left shadow-lift transition-colors hover:bg-surface-hover"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-md bg-secondary-soft text-secondary-text">
                  <Icon size={19} strokeWidth={2} aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-body font-semibold text-ink">{TYPE_LABEL[type]}</span>
                  <span className="block text-label text-ink-3">{TYPE_HINT[type]}</span>
                </span>
                <ChevronRight
                  size={17}
                  strokeWidth={2}
                  aria-hidden
                  className="shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5"
                />
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/**
 * A calendar page with ring tabs and a grid of days, one of them marked, and
 * an event waiting to be added. Drawn with the theme tokens, so it follows
 * light and dark without an asset.
 */
function CalendarIllustration() {
  const cells = Array.from({ length: 15 }, (_, i) => ({ x: 82 + (i % 5) * 16, y: 52 + Math.floor(i / 5) * 16 }))
  return (
    <svg viewBox="0 0 240 120" aria-hidden className="mx-auto block h-auto w-full max-w-[220px]" fill="none">
      {/* A page behind, for depth. */}
      <rect
        x="70"
        y="18"
        width="100"
        height="96"
        rx="10"
        fill="var(--surface)"
        stroke="var(--line-strong)"
        strokeWidth="1.5"
        transform="rotate(-5 120 66)"
      />
      {/* The page. */}
      <rect x="70" y="20" width="100" height="96" rx="10" fill="var(--surface)" stroke="var(--line-strong)" strokeWidth="1.5" />
      {/* Its header band and the two ring tabs. */}
      <path d="M70 30a10 10 0 0 1 10-10h80a10 10 0 0 1 10 10v12H70z" fill="var(--secondary-soft)" />
      <path d="M70 42h100" stroke="var(--line-strong)" strokeWidth="1.5" />
      <rect x="92" y="13" width="5" height="14" rx="2.5" fill="var(--secondary)" />
      <rect x="143" y="13" width="5" height="14" rx="2.5" fill="var(--secondary)" />
      {/* Days, one marked. */}
      {cells.map((cell, i) => (
        <rect
          key={i}
          x={cell.x}
          y={cell.y}
          width="11"
          height="11"
          rx="2.5"
          fill={i === 7 ? 'var(--secondary)' : 'var(--line-strong)'}
          opacity={i === 7 ? 1 : 0.55}
        />
      ))}
      {/* Something to add. */}
      <circle cx="170" cy="22" r="13" fill="var(--secondary)" />
      <path d="M170 15.5v13M163.5 22h13" stroke="var(--on-secondary)" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  )
}
