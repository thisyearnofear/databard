"use client";

import type { ReactNode } from "react";
import { EvidenceLayerBar } from "@/components/evidence/EvidenceLayerBar";
import { useEvidenceLayer } from "@/components/evidence/useEvidenceLayer";

const SURFACE = "agent_id_receipt";

/**
 * Layered instrument shell for an Agent ID receipt detail page: the four
 * ?layer= views map to Summary & Samples / Score Breakdown & Caveats /
 * Hash Verification & Anchor / Replication curl & raw JSON. Every panel stays
 * in the DOM (hidden when inactive) so SSR markup and search-in-page keep
 * working — the bar only changes what is visible.
 */
export function AgentIdReceiptInstrument({
  claim,
  method,
  receipt,
  raw,
}: {
  claim: ReactNode;
  method: ReactNode;
  receipt: ReactNode;
  raw: ReactNode;
}) {
  const { layer } = useEvidenceLayer({ surface: SURFACE });

  return (
    <>
      <EvidenceLayerBar surface={SURFACE} enableKeyboard={false} className="mt-6" />
      <div hidden={layer !== "claim"}>{claim}</div>
      <div hidden={layer !== "method"}>{method}</div>
      <div hidden={layer !== "receipt"}>{receipt}</div>
      <div hidden={layer !== "raw"}>{raw}</div>
    </>
  );
}
