import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** How long the pointer rests before the tooltip shows, like the browser's but quicker. */
const DELAY_MS = 350
const GAP = 8
const MAX_WIDTH = 176

/**
 * The app's tooltip, in place of the browser's `title`: a small paper card
 * with the dialog shadow, shown after a short rest on the trigger (or on
 * keyboard focus inside it). It renders in a portal, so scrolling columns
 * and cards can't clip it; it sits above the trigger, or below when there's
 * no room, and stays inside the window. Hidden on scroll and on press (a drag).
 *
 * The content is visual only (`aria-hidden`): give the trigger its own
 * screen-reader text.
 */
export function Tooltip({
  content,
  children,
  className = '',
}: {
  content: ReactNode
  children: ReactNode
  className?: string
}) {
  const ref = useRef<HTMLSpanElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [place, setPlace] = useState<{ left: number; top: number; below: boolean } | null>(null)

  const cancel = () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }
  const hide = () => {
    cancel()
    setPlace(null)
  }
  const show = (delay: number) => {
    cancel()
    timer.current = setTimeout(() => {
      const trigger = ref.current
      if (!trigger) return
      const rect = trigger.getBoundingClientRect()
      const below = rect.top < 96
      setPlace({
        // Starts at the trigger's left edge, pulled in only if it would leave the window.
        left: Math.max(GAP, Math.min(rect.left, window.innerWidth - MAX_WIDTH - GAP)),
        top: below ? rect.bottom + GAP : rect.top - GAP,
        below,
      })
    }, delay)
  }

  useEffect(() => {
    if (!place) return
    // Anything scrolling (the board, a column) would leave it floating in the wrong place.
    window.addEventListener('scroll', hide, true)
    return () => window.removeEventListener('scroll', hide, true)
  }, [place])
  useEffect(() => cancel, [])

  return (
    <span
      ref={ref}
      onPointerEnter={(event) => event.pointerType === 'mouse' && show(DELAY_MS)}
      onPointerLeave={hide}
      onPointerDown={hide}
      onFocus={() => show(0)}
      onBlur={hide}
      className={`inline-flex min-w-0 ${className}`}
    >
      {children}
      {place &&
        createPortal(
          <div
            aria-hidden
            style={{
              left: place.left,
              top: place.top,
              maxWidth: MAX_WIDTH,
              transform: place.below ? undefined : 'translateY(-100%)',
            }}
            className="pointer-events-none fixed z-50 w-max rounded-lg text-left bg-surface px-3 py-2 text-caption leading-5 text-ink-2 shadow-dialog"
          >
            {content}
          </div>,
          document.body,
        )}
    </span>
  )
}
