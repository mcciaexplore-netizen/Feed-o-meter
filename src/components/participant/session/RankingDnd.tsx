"use client";

/** Ranking on the phone: drag the handle, or use the arrow buttons. Loaded only when a ranking question shows. */
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import type { AnswerProps } from "./answers";

export function RankingDnd({ slide, value, onChange }: AnswerProps) {
  const order = ((value.order as string[] | undefined) ?? slide.options.map((o) => o.id)).filter((id) =>
    slide.options.some((o) => o.id === id),
  );
  const label = (id: string) => slide.options.find((o) => o.id === id)?.label ?? "";
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const move = (from: number, to: number) =>
    to >= 0 && to < order.length && onChange({ order: arrayMove(order, from, to) });
  function onDragEnd(e: DragEndEvent) {
    if (e.over && e.active.id !== e.over.id) move(order.indexOf(String(e.active.id)), order.indexOf(String(e.over.id)));
  }
  return (
    <div>
      <p className="mb-3 text-sm text-ink-600">{t("rank.hint")}</p>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={order} strategy={verticalListSortingStrategy}>
          <ol className="space-y-2">
            {order.map((id, i) => (
              <Item key={id} id={id} index={i} label={label(id)} count={order.length} onMove={move} />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
    </div>
  );
}

function Item({
  id,
  index,
  label,
  count,
  onMove,
}: {
  id: string;
  index: number;
  label: string;
  count: number;
  onMove(from: number, to: number): void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id,
  });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "flex min-h-14 items-center gap-2 rounded-xl bg-white px-2 ring-2 ring-ink-200",
        isDragging && "z-10 shadow-lg ring-brand-500",
      )}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={label}
        className="grid size-11 shrink-0 touch-none place-items-center rounded-lg text-ink-400"
      >
        <svg viewBox="0 0 20 20" className="size-5" fill="currentColor" aria-hidden>
          <circle cx="7" cy="5" r="1.6" />
          <circle cx="13" cy="5" r="1.6" />
          <circle cx="7" cy="10" r="1.6" />
          <circle cx="13" cy="10" r="1.6" />
          <circle cx="7" cy="15" r="1.6" />
          <circle cx="13" cy="15" r="1.6" />
        </svg>
      </button>
      <span className="w-6 font-heading text-lg font-bold text-brand-600">{index + 1}</span>
      <span className="flex-1 py-2 text-lg">{label}</span>
      <button
        type="button"
        aria-label={t("rank.up", { item: label })}
        disabled={index === 0}
        onClick={() => onMove(index, index - 1)}
        className="size-11 rounded-lg bg-ink-100 text-lg disabled:opacity-30"
      >
        ↑
      </button>
      <button
        type="button"
        aria-label={t("rank.down", { item: label })}
        disabled={index === count - 1}
        onClick={() => onMove(index, index + 1)}
        className="size-11 rounded-lg bg-ink-100 text-lg disabled:opacity-30"
      >
        ↓
      </button>
    </li>
  );
}
