import { useEffect, useRef, useSyncExternalStore } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  DndContext,
  MouseSensor,
  TouchSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  sortableKeyboardCoordinates,
  arrayMove,
} from "@dnd-kit/sortable";
import { GripVertical, Hash } from "lucide-react";
import { toast } from "sonner";
import type { Label } from "../../domain/models";
import { useAuth } from "../../shared/hooks";
import { t as tr, useLanguage } from "../../shared/i18n";
import { useSelection } from "../notes/selectionStore";
import "./SidebarLabels.css";

const changed = "ntc-label-order-changed";
function blockDragClick(ref: React.RefObject<number>) {
  ref.current = performance.now() + 350;
}
function subscribe(listener: () => void) {
  window.addEventListener(changed, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(changed, listener);
    window.removeEventListener("storage", listener);
  };
}
function read(key: string) {
  try {
    return localStorage.getItem(key) ?? "[]";
  } catch {
    return "[]";
  }
}
function ordered(labels: Label[], raw: string) {
  let ids: unknown;
  try {
    ids = JSON.parse(raw);
  } catch {
    ids = [];
  }
  const ranks = new Map<string, number>();
  if (Array.isArray(ids))
    ids.forEach((id: unknown, index) => {
      if (typeof id === "string" && !ranks.has(id)) ranks.set(id, index);
    });
  return [...labels].sort(
    (a, b) => (ranks.get(a.id) ?? Infinity) - (ranks.get(b.id) ?? Infinity),
  );
}
function Row({
  label,
  onNavigate,
  clickGuardRef,
  labelPath,
  manualActive,
  onStartSelectionForLabel,
}: {
  label: Label;
  onNavigate: () => void;
  clickGuardRef: React.RefObject<number>;
  labelPath: (label: Label) => string;
  manualActive?: (label: Label) => boolean;
  onStartSelectionForLabel?: (label: Label) => void;
}) {
  const {
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    attributes,
    listeners,
    isDragging,
  } = useSortable({
    id: label.id,
    transition: { duration: 200, easing: "ease-out" },
  });
  const navigate = useNavigate();
  const linkContent = (
    <>
      <Hash size={17} style={{ color: label.color ?? undefined }} />
      <span className="sidebar-label-name" title={label.name}>
        {label.name}
      </span>
    </>
  );
  const { selecting, targetLabel } = useSelection();
  const isTarget = selecting && targetLabel?.id === label.id;
  // A pending single-click navigation (deferred so a second click on the same
  // label can win and enter bulk-select mode instead).
  const pendingNav = useRef<{ id: string; timer: number } | null>(null);
  useEffect(() => {
    return () => {
      if (pendingNav.current) window.clearTimeout(pendingNav.current.timer);
    };
  }, []);
  const guardClick = (event: React.MouseEvent) => {
    if (performance.now() < clickGuardRef.current) {
      event.preventDefault();
      return;
    }
    if (selecting) {
      // Already in bulk-select mode: a label click retargets the pending
      // label instead of navigating to its filtered view.
      event.preventDefault();
      onStartSelectionForLabel?.(label);
      return;
    }
    if (!onStartSelectionForLabel) {
      onNavigate();
      return;
    }
    // Double-clicking the label starts bulk-select for it, so a single
    // click's navigation is deferred: a second click on the same label
    // cancels it and enters selection instead of leaving the current view.
    event.preventDefault();
    const pending = pendingNav.current;
    if (pending) window.clearTimeout(pending.timer);
    if (pending && pending.id === label.id) {
      pendingNav.current = null;
      onStartSelectionForLabel(label);
      return;
    }
    pendingNav.current = {
      id: label.id,
      timer: window.setTimeout(() => {
        pendingNav.current = null;
        navigate(labelPath(label));
        onNavigate();
      }, 300),
    };
  };
  return (
    <div
      ref={setNodeRef}
      className={`sidebar-label-row ${isDragging ? "sorting" : ""}${isTarget ? " selecting-target" : ""}`}
      style={{
        transform: transform
          ? `translate3d(0, calc(${transform.y}px / var(--interface-scale)), 0)`
          : undefined,
        transition,
      }}
      onMouseDown={(event) => {
        clickGuardRef.current = 0;
        listeners?.onMouseDown?.(event);
      }}
      onTouchStart={(event) => {
        clickGuardRef.current = 0;
        listeners?.onTouchStart?.(event);
      }}
    >
      {manualActive ? (
        <Link
          to={labelPath(label)}
          onClick={guardClick}
          draggable={false}
          className={manualActive(label) ? "active" : ""}
        >
          {linkContent}
        </Link>
      ) : (
        <NavLink to={labelPath(label)} onClick={guardClick} draggable={false}>
          {linkContent}
        </NavLink>
      )}
      <button
        type="button"
        ref={setActivatorNodeRef}
        className="label-drag-handle"
        {...attributes}
        onKeyDown={(event) => listeners?.onKeyDown?.(event)}
        aria-label={tr("Move {0}", label.name)}
      >
        <GripVertical size={14} />
      </button>
    </div>
  );
}
export function SidebarLabels({
  labels,
  children,
  onNavigate,
  labelPath = (label: Label) => `/labels/${label.id}`,
  manualActive,
  onStartSelectionForLabel,
}: {
  labels: Label[];
  children?: React.ReactNode;
  onNavigate: () => void;
  labelPath?: (label: Label) => string;
  manualActive?: (label: Label) => boolean;
  onStartSelectionForLabel?: (label: Label) => void;
}) {
  useLanguage();
  const auth = useAuth();
  const clickGuardRef = useRef(0);
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    // dnd-kit's document capture handler stops React click propagation but
    // does not cancel the anchor's native navigation after a mouse drag.
    const preventDragClick = (event: MouseEvent) => {
      if (
        performance.now() < clickGuardRef.current &&
        event.target instanceof Node &&
        navRef.current?.contains(event.target)
      )
        event.preventDefault();
    };
    document.addEventListener("click", preventDragClick, true);
    return () => document.removeEventListener("click", preventDragClick, true);
  }, []);
  const key = `ntc.sidebar-label-order.v1:${auth.session?.userId ?? "anonymous"}`;
  const raw = useSyncExternalStore(subscribe, () => read(key));
  const items = ordered(labels, raw);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 7 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 220, tolerance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  return (
    <nav ref={navRef} className="label-nav" aria-label={tr("Labels")}>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={() => {
          clickGuardRef.current = Infinity;
        }}
        onDragCancel={() => {
          blockDragClick(clickGuardRef);
        }}
        onDragEnd={({ active, over }) => {
          blockDragClick(clickGuardRef);
          if (!over || active.id === over.id) return;
          const from = items.findIndex((l) => l.id === active.id),
            to = items.findIndex((l) => l.id === over.id);
          if (from < 0 || to < 0) return;
          try {
            localStorage.setItem(
              key,
              JSON.stringify(arrayMove(items, from, to).map((l) => l.id)),
            );
            window.dispatchEvent(new Event(changed));
          } catch {
            toast.error(tr("Could not save"));
          }
        }}
      >
        <SortableContext
          items={items.map((l) => l.id)}
          strategy={verticalListSortingStrategy}
        >
          {items.map((label) => (
            <Row
              key={label.id}
              label={label}
              onNavigate={onNavigate}
              clickGuardRef={clickGuardRef}
              labelPath={labelPath}
              manualActive={manualActive}
              onStartSelectionForLabel={onStartSelectionForLabel}
            />
          ))}
        </SortableContext>
      </DndContext>
      {children}
    </nav>
  );
}
