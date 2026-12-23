import { useId, type ReactNode } from 'react'

/** A titled card of label/value rows, as used in the detail drawers. */
export function Panel({
  title,
  className = '',
  plain = false,
  children,
}: {
  title: string
  className?: string
  /** Free content (a list, a form) instead of Detail rows. */
  plain?: boolean
  children: ReactNode
}) {
  const id = useId()
  return (
    // Row panels don't clip, so a drop-down in a row (the deal's owner picker) can open past the
    // panel's edge; the header rounds its own top corners instead.
    <section
      aria-labelledby={id}
      className={`rounded-xl bg-surface shadow-lift ${plain ? 'overflow-hidden' : ''} ${className}`}
    >
      <h3
        id={id}
        className="rounded-t-xl border-b border-line bg-canvas/50 px-3.5 py-2 text-caption font-semibold text-ink-2"
      >
        {title}
      </h3>
      {plain ? children : <dl className="divide-y divide-line">{children}</dl>}
    </section>
  )
}

/** One label/value row inside a Panel. */
export function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr] items-baseline gap-3 px-3.5 py-2.5">
      <dt className="text-label font-medium text-ink-2">{label}</dt>
      <dd className="min-w-0 break-words text-body text-ink">{children}</dd>
    </div>
  )
}

/** A quiet value, e.g. "Not provided". */
export function Muted({ children }: { children: ReactNode }) {
  return <span className="text-ink-3">{children}</span>
}
