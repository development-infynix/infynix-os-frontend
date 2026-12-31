import { Menu } from 'lucide-react'
import { ThemeToggle } from '@/components/ThemeToggle'
import { NotificationsBell } from '@/notifications/components/NotificationsBell'

interface HeaderProps {
  title: string
  onOpenMenu: () => void
}

export function Header({ title, onOpenMenu }: HeaderProps) {
  return (
    <header className="sticky top-0 z-10 flex h-header shrink-0 items-center gap-2 border-b border-line bg-canvas/90 px-3 backdrop-blur-sm sm:px-10 lg:pr-5">
      <p className="min-w-0 truncate text-[20px] leading-7 font-semibold tracking-title text-ink sm:text-body sm:tracking-normal">{title}</p>
      <div className="flex-1" />
      {/* One button group on the right, with a regular button’s corners: theme | bell | Menu (the menu button is only below desktop). */}
      <div className="card-3d flex shrink-0 items-center rounded-lg p-1">
        <ThemeToggle className="size-9 rounded-md" />
        <span aria-hidden className="mx-1 h-6 w-px bg-line" />
        <NotificationsBell />
        <span aria-hidden className="mx-1 h-6 w-px bg-line lg:hidden" />
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Open menu"
          className="grid size-9 cursor-pointer place-items-center rounded-md text-ink-2 transition-[color,background-color,scale] duration-150 ease-out hover:bg-surface-hover hover:text-ink active:scale-95 lg:hidden"
        >
          <Menu size={20} strokeWidth={1.75} />
        </button>
      </div>
    </header>
  )
}
