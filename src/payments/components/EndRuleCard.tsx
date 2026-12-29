import { useId } from 'react'
import { Button } from '@/components/Button'

/**
 * The danger-zone card that ends a payment rule, in the rule's content area
 * (Payment actions, and the rule details drawer on Payments › Rules). Ending
 * archives the rule: its payments and history stay.
 */
export function EndRuleCard({ onEnd, disabled = false }: { onEnd: () => void; disabled?: boolean }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="rounded-xl bg-surface p-3.5 shadow-[inset_0_0_0_1px_var(--danger-soft)]">
      <h3 id={id} className="text-label font-semibold text-danger">
        Danger zone
      </h3>
      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-3">
        <p className="min-w-0 flex-1 basis-56 text-label text-ink-2">
          To change the amount or dates, end this rule and add a new one.
        </p>
        <Button size="sm" variant="secondary" className="text-danger" onClick={onEnd} disabled={disabled}>
          End rule
        </Button>
      </div>
    </section>
  )
}
