import type { PipelineKind } from '../types'

/**
 * Two tiles: the record (a company or a person) and, dashed, the pipeline it
 * would go into, a funnel, with an arrow between them.
 */
export function NoPipelineIllustration({ kind }: { kind: PipelineKind }) {
  return (
    <svg viewBox="20 27 138 64" aria-hidden className="mx-auto block h-auto w-full max-w-[150px]" fill="none">
      {/* The pipeline: the same tile, dashed because there isn't one. */}
      <rect
        x="104"
        y="37"
        width="44"
        height="44"
        rx="11"
        fill="var(--surface)"
        stroke="var(--line-strong)"
        strokeWidth="1.6"
        strokeDasharray="4 3"
      />
      <path
        d="M114 49h24l-9 11v9l-6 3V60z"
        fill="var(--surface-hover)"
        stroke="var(--ink-3)"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      {/* The record, waiting. */}
      <rect x="30" y="37" width="44" height="44" rx="11" fill="var(--secondary-soft)" stroke="var(--secondary)" strokeWidth="1.6" />
      {kind === 'company' ? (
        <g stroke="var(--secondary)" strokeWidth="1.7" strokeLinejoin="round" fill="var(--surface)">
          <rect x="42" y="47" width="13" height="24" rx="1.5" />
          <rect x="55" y="55" width="8" height="16" rx="1.5" />
          <path d="M46 53h5M46 58h5M46 63h5" strokeLinecap="round" />
        </g>
      ) : (
        <g stroke="var(--secondary)" strokeWidth="1.7" fill="var(--surface)">
          <circle cx="52" cy="53" r="6" />
          <path d="M41 72c1.5-6 5.6-9 11-9s9.5 3 11 9" strokeLinecap="round" />
        </g>
      )}
      {/* Where it would go. */}
      <path d="M80 59h14" stroke="var(--line-strong)" strokeWidth="1.8" strokeLinecap="round" strokeDasharray="3 4" />
      <path d="M92 54l5 5-5 5" stroke="var(--line-strong)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
