import {
  closestCenter,
  defaultDropAnimationSideEffects,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  rectIntersection,
  TouchSensor,
  getFirstCollision,
  useSensor,
  useSensors,
  type Announcements,
  type AutoScrollOptions,
  type CollisionDetection,
  type DropAnimation,
  type Active,
  type DragEndEvent,
  type Over,
  type DragStartEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core'
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import type { BoardColumns, CrmDeal, CrmStage } from '../types'
import { KanbanCard } from './KanbanCard'
import { KanbanColumn } from './KanbanColumn'

export interface BoardScrollState {
  canPrev: boolean
  canNext: boolean
}

export interface KanbanBoardHandle {
  /** Scrolls one column left (-1) or right (1). */
  scrollByColumn: (direction: -1 | 1) => void
}

/** A drop the board wants saved. */
export interface BoardMove {
  dealId: string
  stageId: string
  /** Index within the stage after the drop. */
  position: number
  /** The board as it was before this drag, to put back if the save fails. */
  before: BoardColumns
}

export interface KanbanBoardProps {
  stages: CrmStage[]
  columns: BoardColumns
  onColumnsChange: (next: BoardColumns) => void
  /** Every stage's true count, so a capped column still shows its total. */
  totals?: Record<string, number>
  /** Persists a drop: the deal's new stage and index within it. */
  onMove?: (move: BoardMove) => void
  /**
   * True while a card is held. The page keeps refetches off the board meanwhile:
   * the drag lives in the same cache, so a refetch landing mid-drag would yank
   * the card back to where the server last had it.
   */
  onDraggingChange?: (dragging: boolean) => void
  selectable?: boolean
  selectedIds?: ReadonlySet<string>
  onToggleSelect?: (id: string) => void
  highlightedId?: string | null
  /** Turns dragging off, e.g. in select mode. */
  dragDisabled?: boolean
  onView?: (deal: CrmDeal) => void
  onOptions?: (deal: CrmDeal, anchor: HTMLElement) => void
  onScrollStateChange?: (state: BoardScrollState) => void
  /** Loads a stage's next page as the reader nears the bottom of its column. */
  onLoadMore?: (stageId: string) => void
  /** Stages with a page request in flight. */
  loadingStages?: ReadonlySet<string>
  /** Stages whose last page request failed. */
  failedStages?: ReadonlySet<string>
}

/** A place on the board: a stage, and an index among its cards other than the held one. */
interface DropTarget {
  stageId: string
  index: number
}

const NO_SELECTION: ReadonlySet<string> = new Set()

/** The held card settles into its landing slot; the real card stays hidden until it arrives. */
const DROP_ANIMATION: DropAnimation = {
  duration: 180,
  easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
  sideEffects: defaultDropAnimationSideEffects({ styles: { active: { opacity: '0' } } }),
}
const COLUMN_GAP = 16 // gap-4
const noop = () => {}

/** Whether the drag was started from the keyboard (Space/Enter on a focused card). */
const isKeyboardDrag = (event: Event | null) => typeof KeyboardEvent !== 'undefined' && event instanceof KeyboardEvent

/**
 * The pipeline board: one column per stage, cards sortable inside a column and
 * draggable between columns. While a card is held the other cards stay put
 * (the column under it is highlighted); they rearrange on the drop (mouse, touch after a short press, or keyboard:
 * Space to pick up, arrows to move, Space to drop, Escape to cancel).
 */
export const KanbanBoard = forwardRef<KanbanBoardHandle, KanbanBoardProps>(function KanbanBoard(
  {
    stages,
    columns: columnsProp,
    onColumnsChange,
    totals,
    onMove,
    onDraggingChange,
    selectable = false,
    selectedIds = NO_SELECTION,
    onToggleSelect,
    highlightedId = null,
    dragDisabled = false,
    onView,
    onOptions,
    onScrollStateChange,
    onLoadMore,
    loadingStages = NO_SELECTION,
    failedStages = NO_SELECTION,
  },
  ref,
) {
  const [activeId, setActiveId] = useState<UniqueIdentifier | null>(null)
  /**
   * The board as just dropped, shown until the page's copy catches up. The page
   * stores the drop in the query cache, which re-renders a moment later; until
   * then the card would still sit in its old slot, and the drop animation would
   * fly it back there before everything jumped. Rendering the drop here, in the
   * same commit as the drop, lets the card glide straight into its new place.
   */
  const [dropped, setDropped] = useState<BoardColumns | null>(null)
  const [seenColumns, setSeenColumns] = useState(columnsProp)
  if (columnsProp !== seenColumns) {
    setSeenColumns(columnsProp)
    setDropped(null)
  }
  const columns = dropped ?? columnsProp
  /** Where the card started, so a drop that changed nothing isn't saved. */
  const dragOrigin = useRef<DropTarget | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  /** Set for keyboard drags: only they get focus put back on the card afterwards. */
  const keyboardDrag = useRef(false)
  /** The last target found, for the gaps between cards where nothing is under the pointer. */
  const lastOverId = useRef<UniqueIdentifier | null>(null)

  /**
   * Which card or column the held card is over: the column under the pointer
   * (or overlapping the card, for keyboard drags), then the nearest card in it.
   */
  const collisionDetection = useCallback<CollisionDetection>(
    (args) => {
      const underPointer = pointerWithin(args)
      const hits = underPointer.length ? underPointer : rectIntersection(args)
      let overId = getFirstCollision(hits, 'id')
      if (overId == null) return lastOverId.current != null ? [{ id: lastOverId.current }] : []

      const cards = columns[String(overId)]
      if (cards?.length) {
        // Over a column: aim at its nearest card, so the drop index follows the pointer.
        const inColumn = new Set(cards.map((deal) => deal.id))
        overId =
          closestCenter({
            ...args,
            droppableContainers: args.droppableContainers.filter((container) =>
              inColumn.has(String(container.id)),
            ),
          })[0]?.id ?? overId
      }
      lastOverId.current = overId
      return [{ id: overId }]
    },
    [columns],
  )

  /**
   * Edge scrolling while a card is held. Only the board and its columns may
   * scroll, never the page around them; a gentler zone and speed than the
   * default stop it racing away; and no "layout shift" correction.
   */
  const autoScroll = useMemo<AutoScrollOptions>(
    () => ({
      threshold: { x: 0.12, y: 0.12 },
      acceleration: 6,
      layoutShiftCompensation: false,
      canScroll: (element) => scroller.current?.contains(element) ?? false,
    }),
    [],
  )

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // A short press before dragging, so a swipe still scrolls the board on phones.
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const boardTotal = useMemo(
    () =>
      totals
        ? Object.values(totals).reduce((sum, count) => sum + count, 0)
        : stages.reduce((sum, stage) => sum + (columns[stage.id]?.length ?? 0), 0),
    [stages, columns, totals],
  )

  /** The stage a card or column id belongs to. */
  const findStage = useCallback(
    (id: UniqueIdentifier | undefined): string | null => {
      if (id === undefined) return null
      const key = String(id)
      if (key in columns) return key
      return stages.find((stage) => columns[stage.id]?.some((deal) => deal.id === key))?.id ?? null
    },
    [columns, stages],
  )

  const findDeal = useCallback(
    (id: UniqueIdentifier | null): CrmDeal | null => {
      if (id === null) return null
      for (const stage of stages) {
        const deal = columns[stage.id]?.find((item) => item.id === String(id))
        if (deal) return deal
      }
      return null
    },
    [columns, stages],
  )

  const stageName = (id: string | null) => stages.find((stage) => stage.id === id)?.name ?? 'the board'

  /**
   * Where a drop over `over` puts the card: a stage and an index among that
   * stage's other cards (the held card left out). Before the card it's over,
   * or after it once the held card's middle passes that card's middle.
   */
  function targetFor(active: Active, over: Over | null): DropTarget | null {
    if (!over) return null
    if (String(over.id) === String(active.id)) return dragOrigin.current
    const stageId = findStage(over.id)
    if (!stageId) return null
    const others = (columns[stageId] ?? []).filter((deal) => deal.id !== String(active.id))
    const overIndex = others.findIndex((deal) => deal.id === String(over.id))
    if (overIndex < 0) return { stageId, index: others.length } // the column itself: the end
    const held = active.rect.current.translated
    const below = held ? held.top + held.height / 2 > over.rect.top + over.rect.height / 2 : false
    return { stageId, index: overIndex + (below ? 1 : 0) }
  }

  const sameTarget = (a: DropTarget | null, b: DropTarget | null) =>
    a?.stageId === b?.stageId && a?.index === b?.index

  function onDragStart({ active, activatorEvent }: DragStartEvent) {
    keyboardDrag.current = isKeyboardDrag(activatorEvent)
    onDraggingChange?.(true)
    const stageId = findStage(active.id)
    const index = stageId
      ? (columns[stageId] ?? []).findIndex((deal) => deal.id === String(active.id))
      : -1
    dragOrigin.current = stageId && index >= 0 ? { stageId, index } : null
    setActiveId(active.id)
  }

  /**
   * dnd-kit's own focus restore calls focus() without preventScroll, so after a
   * mouse drop the browser scrolled the board to wherever the card landed. It's
   * off; keyboard users still get focus back on the card they moved.
   */
  function finishDrag(id: UniqueIdentifier) {
    setActiveId(null)
    dragOrigin.current = null
    lastOverId.current = null
    if (keyboardDrag.current) {
      requestAnimationFrame(() => document.getElementById(`deal-${String(id)}`)?.focus())
    }
    keyboardDrag.current = false
  }

  /** The drop: now the cards rearrange, and the move is saved. */
  function onDragEnd({ active, over }: DragEndEvent) {
    const origin = dragOrigin.current
    const target = targetFor(active, over)
    finishDrag(active.id)

    const from = origin?.stageId
    const moving = from ? (columns[from] ?? []).find((deal) => deal.id === String(active.id)) : undefined
    if (!origin || !from || !target || !moving || sameTarget(origin, target)) {
      onDraggingChange?.(false)
      return
    }

    const before = columns
    const withoutFrom = { ...columns, [from]: (columns[from] ?? []).filter((deal) => deal.id !== moving.id) }
    const others = withoutFrom[target.stageId] ?? []
    const next = {
      ...withoutFrom,
      [target.stageId]: [...others.slice(0, target.index), moving, ...others.slice(target.index)],
    }
    setDropped(next)
    onColumnsChange(next)
    onMove?.({ dealId: moving.id, stageId: target.stageId, position: target.index, before })
    // After onMove, so the save is already pending when the page looks for work to refetch.
    onDraggingChange?.(false)
  }

  function onDragCancel({ active }: { active: { id: UniqueIdentifier } }) {
    finishDrag(active.id)
    onDraggingChange?.(false)
  }

  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${findDeal(active.id)?.name ?? 'deal'} in ${stageName(findStage(active.id))}.`,
    onDragOver: ({ active, over }) =>
      over ? `${findDeal(active.id)?.name ?? 'Deal'} is over ${stageName(findStage(over.id))}.` : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? `Dropped ${findDeal(active.id)?.name ?? 'deal'} in ${stageName(findStage(over.id))}.`
        : `Dropped ${findDeal(active.id)?.name ?? 'deal'}.`,
    onDragCancel: ({ active }) => `Cancelled. ${findDeal(active.id)?.name ?? 'Deal'} is back where it was.`,
  }

  // Prev / next arrows: scroll by one column and report whether either end is reached.
  const reportScroll = useCallback(() => {
    const el = scroller.current
    if (!el || !onScrollStateChange) return
    onScrollStateChange({
      canPrev: el.scrollLeft > 1,
      canNext: el.scrollLeft + el.clientWidth < el.scrollWidth - 1,
    })
  }, [onScrollStateChange])

  useEffect(() => {
    const el = scroller.current
    if (!el) return
    reportScroll()
    el.addEventListener('scroll', reportScroll, { passive: true })
    const observer = new ResizeObserver(reportScroll)
    observer.observe(el)
    return () => {
      el.removeEventListener('scroll', reportScroll)
      observer.disconnect()
    }
  }, [reportScroll, stages.length])

  useImperativeHandle(
    ref,
    () => ({
      scrollByColumn(direction) {
        const el = scroller.current
        const column = el?.querySelector<HTMLElement>('[data-stage-column]')
        if (!el || !column) return
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        el.scrollBy({ left: direction * (column.offsetWidth + COLUMN_GAP), behavior: reduce ? 'auto' : 'smooth' })
      },
    }),
    [],
  )

  const activeDeal = findDeal(activeId)

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      autoScroll={autoScroll}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={onDragCancel}
      accessibility={{
        restoreFocus: false,
        announcements,
        screenReaderInstructions: {
          draggable:
            'To move a deal, press Space or Enter to pick it up. Use the arrow keys to move it between and within stages, Space or Enter to drop it, or Escape to cancel.',
        },
      }}
    >
      <div
        ref={scroller}
        role="region"
        aria-label="Pipeline board"
        // Tablet and up: pinned to the edges of the page's board slot (see CrmPage), so its height is fixed and
        // every column scrolls its own cards instead of growing the page. Edge to edge: -10 on the sides, padded back.
        // overflow-y-hidden: overflow-x-auto alone makes the y axis scrollable too, so the board itself could
        // drift up and down; only the columns scroll vertically.
        className="-mx-5 flex gap-4 overflow-x-auto overflow-y-hidden px-5 pb-3 [scrollbar-width:thin] max-sm:snap-x max-sm:snap-mandatory max-sm:scroll-px-5 sm:absolute sm:inset-y-0 sm:-right-10 sm:-left-10 sm:mx-0 sm:px-10"
      >
        {stages.map((stage, index) => (
          <KanbanColumn
            key={stage.id}
            stage={stage}
            index={index + 1}
            deals={columns[stage.id] ?? []}
            total={totals?.[stage.id]}
            boardTotal={boardTotal}
            selectable={selectable}
            selectedIds={selectedIds}
            highlightedId={highlightedId}
            dragDisabled={dragDisabled}
            onToggleSelect={onToggleSelect ?? noop}
            onView={onView}
            onOptions={onOptions}
            onLoadMore={onLoadMore}
            loadingMore={loadingStages.has(stage.id)}
            loadMoreFailed={failedStages.has(stage.id)}
            loadPaused={activeId !== null}
          />
        ))}
      </div>

      <DragOverlay dropAnimation={DROP_ANIMATION}>{activeDeal ? <KanbanCard deal={activeDeal} overlay /> : null}</DragOverlay>
    </DndContext>
  )
})
