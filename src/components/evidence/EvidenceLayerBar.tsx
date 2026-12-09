"use client";

import { useState } from "react";
import { EVIDENCE_LAYER_META, EVIDENCE_LAYERS, type EvidenceLayer } from "@/lib/evidence-layer";
import { useEvidenceLayer } from "./useEvidenceLayer";

/**
 * Instrument rail for the URL-addressable evidence layers: keycap hints
 * (`[1] Finding` … `[4] Raw JSON`) + a "Copy layer link" button that hands a
 * skeptical colleague — or an agent — the exact ?layer= URL.
 */
export function EvidenceLayerBar({
  surface,
  allowed = EVIDENCE_LAYERS,
  defaultLayer,
  enableKeyboard = true,
  className = "",
}: {
  surface: string;
  allowed?: readonly EvidenceLayer[];
  defaultLayer?: EvidenceLayer;
  enableKeyboard?: boolean;
  className?: string;
}) {
  const { layer, setLayer } = useEvidenceLayer({
    surface,
    allowed,
    defaultLayer: defaultLayer ?? allowed[0] ?? "claim",
    enableKeyboard,
  });
  const [copied, setCopied] = useState(false);
  const items = EVIDENCE_LAYER_META.filter((meta) => allowed.includes(meta.id));

  async function copyLayerLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div
      role="group"
      aria-label="Evidence layers"
      className={`flex flex-wrap items-center gap-x-1 gap-y-2 font-mono text-[10px] uppercase tracking-[0.16em] ${className}`}
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          aria-pressed={layer === item.id}
          onClick={() => setLayer(item.id, "click")}
          className={`inline-flex min-h-11 items-center gap-1.5 border px-2.5 transition-colors ${
            layer === item.id
              ? "border-[var(--accent)]/60 bg-[var(--accent)]/10 text-[var(--text)]"
              : "border-transparent text-[var(--text-muted)] hover:border-[var(--border)] hover:text-[var(--text)]"
          }`}
        >
          <span aria-hidden="true" className="text-[var(--text-muted)]">[{item.key}]</span>
          {item.label}
        </button>
      ))}
      <button
        type="button"
        onClick={copyLayerLink}
        className="ml-auto inline-flex min-h-11 items-center border border-transparent px-2.5 text-[var(--accent)] transition-colors hover:border-[var(--border)]"
      >
        {copied ? "Link copied" : "Copy layer link"}
      </button>
    </div>
  );
}
