import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ChevronDown, ChevronUp, GripVertical } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from './ui/button';

export function SortableGroup({ ids, onMove, children }: {
  ids: string[]; onMove: (from: number, to: number) => void; children: ReactNode;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  return <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={({ active, over }) => {
    if (over && active.id !== over.id) onMove(ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
  }}>
    <SortableContext items={ids} strategy={rectSortingStrategy}>{children}</SortableContext>
  </DndContext>;
}

export function SortableItem({ id, name, disabled = false, className, children }: {
  id: string; name: string; disabled?: boolean; className: string; children: (handle: ReactNode) => ReactNode;
}) {
  const { t } = useTranslation();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id, disabled });
  const style = { transform: CSS.Translate.toString(transform), transition, zIndex: isDragging ? 2 : undefined };
  const handle = disabled ? null : <Button variant="ghost" size="icon" className="drag-handle"
    ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={t('drag', { name })} title={t('drag', { name })}>
    <GripVertical size={17} />
  </Button>;
  return <li className={className} ref={setNodeRef} style={style}>{children(handle)}</li>;
}

export function MoveButtons({ index, length, name, onMove }: {
  index: number; length: number; name: string; onMove: (from: number, to: number) => void;
}) {
  const { t } = useTranslation();
  return <>
    <Button variant="ghost" size="icon" onClick={() => onMove(index, index - 1)}
      disabled={index === 0} aria-label={t('previous', { name })}><ChevronUp size={16} /></Button>
    <Button variant="ghost" size="icon" onClick={() => onMove(index, index + 1)}
      disabled={index + 1 === length} aria-label={t('next', { name })}><ChevronDown size={16} /></Button>
  </>;
}

export { arrayMove };
