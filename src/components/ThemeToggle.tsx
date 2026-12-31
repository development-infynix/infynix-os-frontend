import { Moon, Sun } from 'lucide-react'
import { useTheme } from '@/lib/theme'

/** A flat icon button, round by default; `className` sets its size and corners (square-ish in the header's button group). */
export function ThemeToggle({ className = 'size-9 rounded-full' }: { className?: string }) {
  const { theme, toggle } = useTheme()
  const next = theme === 'dark' ? 'light' : 'dark'
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
      className={`grid shrink-0 cursor-pointer place-items-center text-ink-2 transition-[color,background-color,scale] duration-150 ease-out hover:bg-surface-hover hover:text-ink active:scale-95 ${className}`}
    >
      {theme === 'dark' ? <Sun size={17} strokeWidth={1.75} /> : <Moon size={17} strokeWidth={1.75} />}
    </button>
  )
}
