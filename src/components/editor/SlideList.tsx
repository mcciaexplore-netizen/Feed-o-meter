"use client";

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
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
import type { ThemeName } from "@/lib/schemas";
import { SLIDE_TYPE_LABELS } from "@/lib/slides/defaults";
import { cn } from "@/lib/cn";
import { SlideView } from "@/components/slides/SlideView";
import type { DraftSlide } from "./useDeckEditor";

export function SlideList({
  slides,
  selectedId,
  theme,
  onSelect,
  onReorder,
  onDuplicate,
  onDelete,
}: {
  slides: DraftSlide[];
  selectedId: string | null;
  theme: ThemeName;
  onSelect(id: string): void;
  onReorder(ids: string[]): void;
  onDuplicate(id: string): void;
  onDelete(slide: DraftSlide): void;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return;
    const ids = slides.map((s) => s.id);
    onReorder(arrayMove(ids, ids.indexOf(String(e.active.id)), ids.indexOf(String(e.over.id))));
  }
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={onDragEnd}
      accessibility={{
        screenReaderInstructions: {
          draggable:
            "To move a slide, press space or enter, use the up and down arrows, then press space or enter again.",
        },
      }}
    >
      <SortableContext items={slides.map((s) => s.id)} strategy={verticalListSortingStrategy}>
        <ol className="space-y-2" aria-label="Slides">
          {slides.map((s, i) => (
            <Thumb
              key={s.id}
              slide={s}
              index={i}
              theme={theme}
              selected={s.id === selectedId}
              onSelect={onSelect}
              onDuplicate={onDuplicate}
              onDelete={onDelete}
            />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  );
}

function Thumb({
  slide,
  index,
  theme,
  selected,
  onSelect,
  onDuplicate,
  onDelete,
}: {
  slide: DraftSlide;
  index: number;
  theme: ThemeName;
  selected: boolean;
  onSelect(id: string): void;
  onDuplicate(id: string): void;
  onDelete(slide: DraftSlide): void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: slide.id,
  });
  const name = `Slide ${index + 1}: ${SLIDE_TYPE_LABELS[slide.type]}`;
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("group relative", isDragging && "z-10 opacity-80")}
    >
      <div className="flex gap-1.5">
        <div className="flex w-6 shrink-0 flex-col items-center pt-1">
          <span className={cn("text-xs font-semibold", selected ? "text-green-800" : "text-ink-500")}>{index + 1}</span>
          <button
            type="button"
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            aria-label={`Move ${name}`}
            className="mt-1 cursor-grab rounded p-0.5 text-ink-400 hover:bg-ink-100 hover:text-ink-700 active:cursor-grabbing"
          >
            <svg viewBox="0 0 20 20" className="size-4" fill="currentColor" aria-hidden>
              <circle cx="7" cy="5" r="1.5" />
              <circle cx="13" cy="5" r="1.5" />
              <circle cx="7" cy="10" r="1.5" />
              <circle cx="13" cy="10" r="1.5" />
              <circle cx="7" cy="15" r="1.5" />
              <circle cx="13" cy="15" r="1.5" />
            </svg>
          </button>
        </div>
        <button
          type="button"
          onClick={() => onSelect(slide.id)}
          aria-current={selected || undefined}
          aria-label={`${name}${slide.title ? `, ${slide.title}` : ""}`}
          className={cn(
            "block min-w-0 flex-1 overflow-hidden rounded-md ring-2 transition",
            selected ? "ring-brand-500" : "ring-transparent hover:ring-ink-300",
          )}
        >
          <div className="pointer-events-none">
            <SlideView slide={slide} theme={theme} className="rounded-md" label={name} />
          </div>
        </button>
      </div>
      <div className="absolute top-1 right-1 hidden gap-1 group-focus-within:flex group-hover:flex">
        <button
          type="button"
          onClick={() => onDuplicate(slide.id)}
          aria-label={`Duplicate ${name}`}
          title="Duplicate"
          className="rounded bg-white/90 px-1.5 text-xs shadow ring-1 ring-ink-200 hover:bg-white"
        >
          ⧉
        </button>
        {slide.type !== "join_instructions" && (
          <button
            type="button"
            onClick={() => onDelete(slide)}
            aria-label={`Delete ${name}`}
            title="Delete"
            className="rounded bg-white/90 px-1.5 text-xs text-danger-700 shadow ring-1 ring-ink-200 hover:bg-white"
          >
            ✕
          </button>
        )}
      </div>
    </li>
  );
}
