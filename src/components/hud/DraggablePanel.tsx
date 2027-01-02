import { useEffect, useRef, useState } from "react";
import type {
  CSSProperties,
  PointerEvent as ReactPointerEvent,
  ReactElement,
  ReactNode,
} from "react";

import type { PanelId, PanelOffset } from "@/lib/settings/config-store";

const VIEWPORT_MARGIN_PX = 8;

const INTERACTIVE_TAGS = new Set(["BUTTON", "INPUT", "SELECT", "TEXTAREA", "A", "LABEL"]);

export function clampPanelOffsetToViewport(params: {
  desiredOffset: PanelOffset;
  currentOffset: PanelOffset;
  rectLeft: number;
  rectTop: number;
  rectWidth: number;
  rectHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  marginPx?: number;
}): PanelOffset {
  const {
    desiredOffset,
    currentOffset,
    rectLeft,
    rectTop,
    rectWidth,
    rectHeight,
    viewportWidth,
    viewportHeight,
    marginPx = VIEWPORT_MARGIN_PX,
  } = params;
  // Base (untranslated) top-left position of the element inside the viewport.
  const baseLeft = rectLeft - currentOffset.x;
  const baseTop = rectTop - currentOffset.y;
  const minLeft = marginPx;
  const maxLeft = Math.max(marginPx, viewportWidth - rectWidth - marginPx);
  const minTop = marginPx;
  const maxTop = Math.max(marginPx, viewportHeight - rectHeight - marginPx);
  const clampedLeft = Math.max(minLeft, Math.min(maxLeft, baseLeft + desiredOffset.x));
  const clampedTop = Math.max(minTop, Math.min(maxTop, baseTop + desiredOffset.y));
  return {
    x: Math.round(clampedLeft - baseLeft),
    y: Math.round(clampedTop - baseTop),
  };
}

type DomLikeNode = EventTarget & {
  parentNode: EventTarget | null;
};

type DomElementLike = DomLikeNode & {
  tagName: string;
  role: string | null;
  dataset: DOMStringMap;
};

function isDomLikeNode(target: EventTarget | null): target is DomLikeNode {
  return target !== null && "parentNode" in target;
}

function isDomElementLike(target: DomLikeNode): target is DomElementLike {
  return "tagName" in target && "dataset" in target;
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  let cur: EventTarget | null = target;
  while (isDomLikeNode(cur)) {
    if (isDomElementLike(cur)) {
      if (INTERACTIVE_TAGS.has(cur.tagName.toUpperCase())) {
        return true;
      }
      if (cur.role === "switch" || cur.role === "tab" || cur.role === "slider") {
        return true;
      }
      if (cur.dataset["dragHandle"] === "true") {
        return false;
      }
    }
    cur = cur.parentNode;
  }
  return false;
}

function isInsideDragHandle(target: EventTarget | null): boolean {
  let cur: EventTarget | null = target;
  while (isDomLikeNode(cur)) {
    if (isDomElementLike(cur) && cur.dataset["dragHandle"] === "true") {
      return true;
    }
    cur = cur.parentNode;
  }
  return false;
}

type DragSession = {
  pointerId: number;
  startX: number;
  startY: number;
  originOffset: PanelOffset;
  latestOffset: PanelOffset;
};

export function DraggablePanel({
  panelId,
  offset,
  zIndex,
  onFocus,
  onOffsetChange,
  className = "",
  children,
}: {
  panelId: PanelId;
  offset: PanelOffset | null;
  zIndex?: number | undefined;
  onFocus?: ((panelId: PanelId) => void) | undefined;
  onOffsetChange: (panelId: PanelId, next: PanelOffset) => void;
  className?: string;
  children: ReactNode;
}): ReactElement {
  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragSession | null>(null);
  const [liveOffset, setLiveOffset] = useState<PanelOffset>(offset ?? { x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);

  // Sync external reset/layout changes when not actively dragging.
  useEffect(() => {
    if (dragRef.current === null) {
      setLiveOffset(offset ?? { x: 0, y: 0 });
    }
  }, [offset]);

  // Keep moved panels strictly inside the viewport across mount and desktop window resizes.
  useEffect(() => {
    const clampCurrent = (): void => {
      const el = containerRef.current;
      if (el === null || window.innerWidth < 768) {
        return;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }
      setLiveOffset((prev) =>
        clampPanelOffsetToViewport({
          desiredOffset: prev,
          currentOffset: prev,
          rectLeft: rect.left,
          rectTop: rect.top,
          rectWidth: rect.width,
          rectHeight: rect.height,
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
        }),
      );
    };
    clampCurrent();
    window.addEventListener("resize", clampCurrent);
    return () => {
      window.removeEventListener("resize", clampCurrent);
    };
  }, []);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0 || window.innerWidth < 768) {
      return;
    }
    if (!isInsideDragHandle(event.target) || isInteractiveTarget(event.target)) {
      return;
    }
    const el = containerRef.current;
    if (el === null) {
      return;
    }
    event.stopPropagation();
    el.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originOffset: liveOffset,
      latestOffset: liveOffset,
    };
    setDragging(true);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const session = dragRef.current;
    const el = containerRef.current;
    if (session === null || session.pointerId !== event.pointerId || el === null) {
      return;
    }
    const dx = event.clientX - session.startX;
    const dy = event.clientY - session.startY;
    const rect = el.getBoundingClientRect();
    const clamped = clampPanelOffsetToViewport({
      desiredOffset: {
        x: session.originOffset.x + dx,
        y: session.originOffset.y + dy,
      },
      currentOffset: session.latestOffset,
      rectLeft: rect.left,
      rectTop: rect.top,
      rectWidth: rect.width,
      rectHeight: rect.height,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    });
    session.latestOffset = clamped;
    setLiveOffset(clamped);
  };

  const finishDrag = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const session = dragRef.current;
    if (session === null || session.pointerId !== event.pointerId) {
      return;
    }
    const el = containerRef.current;
    if (el !== null && el.hasPointerCapture(event.pointerId)) {
      el.releasePointerCapture(event.pointerId);
    }
    dragRef.current = null;
    setDragging(false);
    onOffsetChange(panelId, session.latestOffset);
  };

  const isDesktop = "window" in globalThis && window.innerWidth >= 768;
  const hasOffset = isDesktop && (liveOffset.x !== 0 || liveOffset.y !== 0);
  const style: CSSProperties = {};
  if (hasOffset) {
    style.transform = `translate3d(${String(liveOffset.x)}px, ${String(liveOffset.y)}px, 0)`;
  }
  if (zIndex !== undefined) {
    style.zIndex = zIndex;
  }
  const hasStyle = hasOffset || zIndex !== undefined;

  return (
    <div
      ref={containerRef}
      data-draggable-panel={panelId}
      data-dragging={dragging ? "true" : undefined}
      style={hasStyle ? style : undefined}
      onPointerDownCapture={() => {
        onFocus?.(panelId);
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      className={`${className} ${dragging ? "ring-1 ring-hud/45" : ""}`}
    >
      {children}
    </div>
  );
}
