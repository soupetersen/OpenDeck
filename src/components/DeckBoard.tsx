import React, { useState } from 'react';
import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  horizontalListSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import { Plus } from 'lucide-react';
import { useDeckStore } from '../store/useDeckStore';
import { getStrings } from '../i18n/strings';
import { Column } from './Column';

export const DeckBoard: React.FC = () => {
  const columns = useDeckStore((s) => s.columns);
  const reorderColumns = useDeckStore((s) => s.reorderColumns);
  const setAddColumnOpen = useDeckStore((s) => s.setAddColumnOpen);
  const settings = useDeckStore((s) => s.settings);
  const t = getStrings(settings.language);

  const [activeId, setActiveId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);
    if (over && active.id !== over.id) {
      reorderColumns(String(active.id), String(over.id));
    }
  };

  const activeColumn = activeId ? columns.find((c) => c.id === activeId) : null;

  return (
    <main className="flex-1 h-full overflow-x-auto overflow-y-hidden p-3">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setActiveId(null)}
      >
        <SortableContext items={columns.map((c) => c.id)} strategy={horizontalListSortingStrategy}>
          <div className="h-full flex items-stretch gap-3 w-max">
            {columns.map((col) => (
              <Column key={col.id} column={col} />
            ))}

            {/* Add Column Card at end of deck */}
            <button
              type="button"
              onClick={() => setAddColumnOpen(true)}
              className="h-full w-48 shrink-0 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-2 transition-all cursor-pointer opacity-70 hover:opacity-100"
              style={{
                borderColor: 'var(--od-border-strong)',
                color: 'var(--od-text-secondary)',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = 'var(--od-accent)';
                e.currentTarget.style.color = 'var(--od-accent)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = 'var(--od-border-strong)';
                e.currentTarget.style.color = 'var(--od-text-secondary)';
              }}
            >
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center"
                style={{ backgroundColor: 'var(--od-bg-elevated)' }}
              >
                <Plus className="w-5 h-5" />
              </div>
              <span className="text-xs font-semibold">{t.addColumn}</span>
            </button>
          </div>
        </SortableContext>

        <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.2, 0, 0, 1)' }}>
          {activeColumn ? <Column column={activeColumn} isOverlay /> : null}
        </DragOverlay>
      </DndContext>
    </main>
  );
};
