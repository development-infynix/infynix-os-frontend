interface PaymentsEmptyProps {
  title?: string
  description?: string
}

/**
 * What the payments panel shows before it has anything to show, in the same
 * shape as the Clients and Companies empty states: a drawing, one heading,
 * one sentence. The panel renders this instead of the table.
 */
export function PaymentsEmpty({
  title = 'No payments yet',
  description = 'Payments recorded on deals and opportunities show here, with the total received.',
}: PaymentsEmptyProps) {
  return (
    <div className="grid flex-1 place-items-center px-6 py-10 text-center">
      <div className="max-w-sm">
        <PaymentsIllustration />
        <h2 className="mt-4 text-title font-semibold tracking-title text-ink">{title}</h2>
        <p className="mx-auto mt-1.5 max-w-[38ch] text-body text-ink-2">{description}</p>
      </div>
    </div>
  )
}

/**
 * Two receipts behind a front one with a rupee badge and an empty line still
 * to fill. Drawn with the theme tokens, so it follows light and dark.
 */
function PaymentsIllustration() {
  return (
    <svg viewBox="0 0 240 120" aria-hidden className="mx-auto block h-auto w-full max-w-[220px]" fill="none">
      {/* The receipts behind. */}
      <rect x="58" y="14" width="124" height="74" rx="12" fill="var(--surface-hover)" />
      <rect x="48" y="24" width="144" height="80" rx="13" fill="var(--surface)" stroke="var(--line-strong)" strokeWidth="1.5" />
      {/* The front receipt: badge, name line, amount, and a dashed line still to fill. */}
      <rect x="62" y="38" width="30" height="30" rx="9" fill="var(--secondary)" />
      <path
        d="M71 45.5h12M71 50h12M73.5 45.5c4.4 0 6.3 1.9 6.3 4.5s-1.9 4.5-6.3 4.5h-1.8l8.2 7.5"
        stroke="var(--on-secondary)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="102" y="41" width="58" height="7" rx="3.5" fill="var(--ink-3)" opacity="0.45" />
      <rect x="102" y="55" width="36" height="6" rx="3" fill="var(--line-strong)" />
      <rect x="146" y="53" width="32" height="10" rx="5" fill="var(--secondary-soft)" />
      <path d="M62 84h116" stroke="var(--line-strong)" strokeWidth="1.5" strokeDasharray="4 5" strokeLinecap="round" />
      <circle cx="178" cy="84" r="9" fill="var(--secondary-soft)" />
      <path d="M178 80v8M174 84h8" stroke="var(--secondary-text)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}
