"use client";

import { useRef, useState, type ReactNode } from "react";
import { track } from "@/lib/track";

export function EvidenceLens({
  surface,
  surfaceContent,
  evidenceContent,
  toggleLabel = "X-ray proof",
  className = "",
}: {
  surface: string;
  surfaceContent: ReactNode;
  evidenceContent: ReactNode;
  toggleLabel?: string;
  className?: string;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [hovering, setHovering] = useState(false);
  const [pinned, setPinned] = useState(false);
  const trackedRef = useRef(false);

  const trackOnce = (mode: "pointer" | "toggle") => {
    if (trackedRef.current) return;
    trackedRef.current = true;
    track("evidence_lens_toggle", { surface, mode });
  };

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" || pinned) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const node = hostRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / Math.max(rect.width, 1)) * 100;
    const y = ((event.clientY - rect.top) / Math.max(rect.height, 1)) * 100;
    node.style.setProperty("--lens-x", `${x.toFixed(1)}%`);
    node.style.setProperty("--lens-y", `${y.toFixed(1)}%`);
    if (!hovering) {
      setHovering(true);
      trackOnce("pointer");
    }
  }

  return (
    <div
      ref={hostRef}
      className={`evidence-lens ${hovering ? "is-hovering" : ""} ${pinned ? "is-pinned" : ""} ${className}`}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setHovering(false)}
    >
      <div className="evidence-lens__surface">{surfaceContent}</div>
      <div className="evidence-lens__overlay" aria-hidden={!pinned}>
        {evidenceContent}
      </div>
      <button
        type="button"
        aria-pressed={pinned}
        onClick={() => {
          setPinned((v) => !v);
          trackOnce("toggle");
        }}
        className="evidence-lens__toggle font-mono text-[10px] uppercase tracking-[0.14em]"
      >
        {pinned ? "Close proof view" : toggleLabel}
      </button>
    </div>
  );
}
