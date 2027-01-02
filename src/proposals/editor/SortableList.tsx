import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical } from 'lucide-react'
import type { ReactNode } from 'react'

/** A vertical list reordered by its grips: mouse, touch, or Space then the arrow keys. */
export function SortableList<T extends { id: string }>({
  items,
  onReorder,
  nameOf,
  children,
  className = '',
}: {
  items: T[]
  onReorder: (items: T[]) => void
  /** Names an item for screen readers ("Move Scope"). */
  nameOf: (item: T) => string
  children: (item: T, grip: ReactNode, index: number) => ReactNode
  className?: string
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={({ active, over }) => {
        if (!over || active.id === over.id) return
        const at = (id: unknown) => items.findIndex((item) => item.id === id)
        onReorder(arrayMove(items, at(active.id), at(over.id)))
      }}
    >
      <SortableContext items={items} strategy={verticalListSortingStrategy}>
        <ul className={className}>
          {items.map((item, index) => (
            <Row key={item.id} id={item.id} name={nameOf(item)}>
              {(grip) => children(item, grip, index)}
            </Row>
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  )
}

function Row({ id, name, children }: { id: string; name: string; children: (grip: ReactNode) => ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id })
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={isDragging ? 'relative z-10 opacity-80' : ''}
    >
      {children(
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Move ${name}`}
          className="grid h-9 w-7 shrink-0 cursor-grab touch-none place-items-center rounded-md text-ink-3 hover:bg-surface-hover hover:text-ink active:cursor-grabbing"
        >
          <GripVertical size={16} strokeWidth={2} aria-hidden />
        </button>,
      )}
    </li>
  )
}
