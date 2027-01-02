import type { LucideIcon } from 'lucide-react'
import { Tooltip } from '@/components/Tooltip'

/** A quiet icon button with its name in a tooltip. */
export function IconButton({
  label,
  icon: Icon,
  onClick,
  disabled = false,
  danger = false,
}: {
  label: string
  icon: LucideIcon
  onClick: () => void
  disabled?: boolean
  danger?: boolean
}) {
  return (
    <Tooltip content={label} className="shrink-0">
      <button
        type="button"
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
        className={`grid size-9 place-items-center rounded-md hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent ${
          danger ? 'text-danger' : 'text-ink-3 hover:text-ink'
        }`}
      >
        <Icon size={16} strokeWidth={2} aria-hidden />
      </button>
    </Tooltip>
  )
}
