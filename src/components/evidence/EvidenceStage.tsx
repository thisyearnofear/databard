"use client";

import type { ReactNode } from "react";
import { useEvidenceEntrance } from "./useEvidenceEntrance";

/** Thin client wrapper so server components can gate band entrances. */
export function EvidenceStage({
  children,
  className = "",
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const { ref, armed, visible } = useEvidenceEntrance();
  return (
    <div
      ref={ref}
      className={`evidence-stage ${armed ? "is-armed" : ""} ${visible ? "is-visible" : ""} ${className}`}
      style={delay ? { transitionDelay: `${delay}ms` } : undefined}
    >
      {children}
    </div>
  );
}
