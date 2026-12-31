/** An on/off switch: green when on. */
export function Switch({
  checked,
  label,
  disabled,
  busy = false,
  onChange,
}: {
  checked: boolean
  label: string
  disabled?: boolean
  busy?: boolean
  onChange: (next: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-busy={busy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-5 w-9 shrink-0 rounded-full transition-colors duration-press disabled:cursor-not-allowed ${
        checked ? 'bg-secondary' : 'bg-line-strong'
      } ${disabled && !busy ? 'opacity-60' : ''} ${busy ? 'animate-pulse' : ''}`}
    >
      <span
        aria-hidden
        className={`absolute top-0.5 left-0.5 size-4 rounded-full bg-surface shadow-sm transition-transform duration-press motion-reduce:transition-none ${
          checked ? 'translate-x-4' : ''
        }`}
      />
    </button>
  )
}
