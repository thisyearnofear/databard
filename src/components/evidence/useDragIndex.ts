"use client";

import { useCallback, useRef, useState } from "react";

const CLICK_SLOP = 12;
const FLICK_VELOCITY = 0.35; // px/ms
const STALE_MS = 80;

export function useDragIndex(
  count: number,
  onSelect?: (nextIndex: number, via: "drag" | "button" | "keyboard") => void,
) {
  const [index, setIndexState] = useState(0);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);

  const gesture = useRef({
    pointerId: -1,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastT: 0,
    velocity: 0,
    lockedHorizontal: false,
    abortedVertical: false,
  });

  const wrap = useCallback((n: number) => (count > 0 ? ((n % count) + count) % count : 0), [count]);

  const select = useCallback(
    (next: number, via: "drag" | "button" | "keyboard") => {
      const wrapped = wrap(next);
      setIndexState((prev) => {
        if (prev !== wrapped) onSelect?.(wrapped, via);
        return wrapped;
      });
    },
    [onSelect, wrap],
  );

  const onPointerDown = (event: React.PointerEvent<HTMLElement>) => {
    if (count < 2 || !event.isPrimary || event.button !== 0) return;
    if (event.target instanceof HTMLElement && event.target.closest("a, button, input, textarea, summary")) {
      return;
    }
    gesture.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastT: event.timeStamp,
      velocity: 0,
      lockedHorizontal: false,
      abortedVertical: false,
    };
  };

  const onPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    const g = gesture.current;
    if (event.pointerId !== g.pointerId || g.abortedVertical) return;

    const dx = event.clientX - g.startX;
    const dy = event.clientY - g.startY;

    if (!g.lockedHorizontal) {
      if (Math.abs(dy) > CLICK_SLOP && Math.abs(dy) >= Math.abs(dx)) {
        g.abortedVertical = true;
        return;
      }
      if (Math.abs(dx) > CLICK_SLOP && Math.abs(dx) > Math.abs(dy) * 1.25) {
        g.lockedHorizontal = true;
        setDragging(true);
        try { event.currentTarget.setPointerCapture(event.pointerId); } catch {}
      } else {
        return;
      }
    }

    const dt = event.timeStamp - g.lastT;
    if (dt > 0) {
      g.velocity = g.velocity * 0.7 + ((event.clientX - g.lastX) / dt) * 0.3;
    }
    g.lastX = event.clientX;
    g.lastT = event.timeStamp;
    setDragX(Math.max(-140, Math.min(140, dx)));
  };

  const finish = (event: React.PointerEvent<HTMLElement>, cancelled: boolean) => {
    const g = gesture.current;
    if (event.pointerId !== g.pointerId) return;
    const wasLocked = g.lockedHorizontal;
    const dx = event.clientX - g.startX;
    const freshVelocity = event.timeStamp - g.lastT < STALE_MS ? g.velocity : 0;

    g.pointerId = -1;
    g.lockedHorizontal = false;
    setDragging(false);
    setDragX(0);

    if (cancelled || !wasLocked) return;
    const flicked = Math.abs(freshVelocity) > FLICK_VELOCITY;
    if (Math.abs(dx) > 48 || flicked) {
      const dir = (flicked ? freshVelocity : dx) < 0 ? 1 : -1;
      select(index + dir, "drag");
    }
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (count < 2) return;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      select(index + 1, "keyboard");
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      select(index - 1, "keyboard");
    }
  };

  return {
    index,
    dragX,
    dragging,
    select,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: (e: React.PointerEvent<HTMLElement>) => finish(e, false),
      onPointerCancel: (e: React.PointerEvent<HTMLElement>) => finish(e, true),
      onKeyDown,
    },
  };
}
