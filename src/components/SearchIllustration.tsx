/**
 * The search dialogs' empty states: a badge (a soft round backdrop, a solid
 * rounded tile, a person or a building in front) with a magnifier over its
 * corner. `missing` greys it and puts an ✕ in the magnifier: nothing matched.
 */
export function SearchIllustration({
  subject,
  missing = false,
}: {
  subject: 'client' | 'company' | 'payment' | 'document'
  missing?: boolean
}) {
  if (subject === 'document') return <DocumentSearchIllustration missing={missing} />
  if (subject === 'payment') return <PaymentSearchIllustration missing={missing} />
  return subject === 'company' ? <CompanySearchIllustration missing={missing} /> : <ClientSearchIllustration missing={missing} />
}

/** A payment badge: the same backdrop and tile, with a rupee sign in the foreground colour. */
function PaymentSearchIllustration({ missing }: { missing: boolean }) {
  return (
    <svg viewBox="0 0 120 96" aria-hidden className="mx-auto block h-auto w-full max-w-[110px]" fill="none">
      <circle cx="50" cy="46" r="40" fill={missing ? 'var(--surface-hover)' : 'var(--secondary-soft)'} />
      <rect x="27" y="23" width="46" height="46" rx="13" fill={missing ? 'var(--ink-3)' : 'var(--secondary)'} />
      <path
        d="M40 34h20M40 41h20M44 34c7 0 10 3 10 7s-3 7-10 7h-3l13 12"
        stroke="var(--on-secondary)"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Magnifier missing={missing} />
    </svg>
  )
}

/** A document badge: the same backdrop and tile, with a written page in the foreground colour. */
function DocumentSearchIllustration({ missing }: { missing: boolean }) {
  const tile = missing ? 'var(--ink-3)' : 'var(--secondary)'
  return (
    <svg viewBox="0 0 120 96" aria-hidden className="mx-auto block h-auto w-full max-w-[110px]" fill="none">
      <circle cx="50" cy="46" r="40" fill={missing ? 'var(--surface-hover)' : 'var(--secondary-soft)'} />
      <rect x="27" y="23" width="46" height="46" rx="13" fill={tile} />
      <path d="M40 32h13l8 8v19a2 2 0 0 1-2 2H40a2 2 0 0 1-2-2V34a2 2 0 0 1 2-2z" fill="var(--on-secondary)" />
      <path d="M43 45h12M43 50h12M43 55h7" stroke={tile} strokeWidth="2.4" strokeLinecap="round" />
      <Magnifier missing={missing} />
    </svg>
  )
}

/** A client badge: the company badge's backdrop and tile, with a person in the foreground colour. */
function ClientSearchIllustration({ missing }: { missing: boolean }) {
  return (
    <svg viewBox="0 0 120 96" aria-hidden className="mx-auto block h-auto w-full max-w-[110px]" fill="none">
      <circle cx="50" cy="46" r="40" fill={missing ? 'var(--surface-hover)' : 'var(--secondary-soft)'} />
      <rect x="27" y="23" width="46" height="46" rx="13" fill={missing ? 'var(--ink-3)' : 'var(--secondary)'} />
      <circle cx="50" cy="39" r="7.5" fill="var(--on-secondary)" />
      <path d="M35.5 62c1.6-8 7.4-13 14.5-13s12.9 5 14.5 13a1.8 1.8 0 0 1-1.8 2H37.3a1.8 1.8 0 0 1-1.8-2z" fill="var(--on-secondary)" />
      <Magnifier missing={missing} />
    </svg>
  )
}

/**
 * A company badge: a soft round backdrop, a solid rounded square and a white
 * building with window cut-outs. Greyed when nothing matched.
 */
function CompanySearchIllustration({ missing }: { missing: boolean }) {
  const tile = missing ? 'var(--ink-3)' : 'var(--secondary)'
  const windows = [0, 1, 2].flatMap((row) => [0, 1].map((col) => ({ x: 40 + col * 5.5, y: 41 + row * 7 })))
  return (
    <svg viewBox="0 0 120 96" aria-hidden className="mx-auto block h-auto w-full max-w-[110px]" fill="none">
      <circle cx="50" cy="46" r="40" fill={missing ? 'var(--surface-hover)' : 'var(--secondary-soft)'} />
      <rect x="27" y="23" width="46" height="46" rx="13" fill={tile} />
      {/* The building, in the badge's foreground colour. */}
      <path d="M37 64V39.5a2 2 0 0 1 1.1-1.8l10-5a1.5 1.5 0 0 1 2.2 1.3V64z" fill="var(--on-secondary)" />
      <path d="M52 64V44.5a1.5 1.5 0 0 1 2.1-1.4l7 3.3a2 2 0 0 1 1.2 1.8V64z" fill="var(--on-secondary)" />
      <rect x="34" y="63" width="32" height="2.6" rx="1.3" fill="var(--on-secondary)" />
      {windows.map(({ x, y }) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="3.4" height="3.4" rx="0.8" fill={tile} />
      ))}
      {[0, 1, 2].map((row) => (
        <rect key={row} x="55.5" y={49 + row * 5} width="3.4" height="2.6" rx="0.8" fill={tile} />
      ))}
      <Magnifier missing={missing} />
    </svg>
  )
}

/** The magnifier over the badge's corner; an ✕ inside when nothing matched. */
function Magnifier({ missing }: { missing: boolean }) {
  return (
    <>
      <circle cx="80" cy="64" r="14" fill="var(--surface)" stroke="var(--ink-2)" strokeWidth="2.4" />
      <path d="M90.5 74.5l10 10" stroke="var(--ink-2)" strokeWidth="4" strokeLinecap="round" />
      {missing && <path d="M75 59l10 10M85 59L75 69" stroke="var(--ink-3)" strokeWidth="2" strokeLinecap="round" />}
    </>
  )
}
