"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { track } from "@/lib/track";

export function PaperPeel({
  label,
  hintClosed = "Peel open",
  hintOpen = "Fold back",
  surface,
  section,
  defaultOpen = false,
  className = "",
  children,
}: {
  label: string;
  hintClosed?: string;
  hintOpen?: string;
  surface?: string;
  section?: string;
  defaultOpen?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const trackedRef = useRef(false);
  const panelId = useId();

  function toggle() {
    setOpen((prev) => {
      const next = !prev;
      if (next && surface && section && !trackedRef.current) {
        trackedRef.current = true;
        track("evidence_peel_open", { surface, section });
      }
      return next;
    });
  }

  return (
    <div className={`paper-peel ${open ? "is-open" : ""} ${className}`}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={toggle}
        className="paper-peel__trigger"
      >
        <span className="text-left text-xs font-semibold sm:text-sm">{label}</span>
        <span className="paper-peel__hint font-mono text-[10px] uppercase tracking-[0.16em]" aria-hidden="true">
          {open ? hintOpen : hintClosed}
        </span>
      </button>
      <div className="paper-peel__corner" aria-hidden="true" />
      <div id={panelId} className="paper-peel__underlay">
        <div className="paper-peel__content">{children}</div>
      </div>
    </div>
  );
}
