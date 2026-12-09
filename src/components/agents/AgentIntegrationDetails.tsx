"use client";

import type { ReactNode } from "react";
import { PaperPeel } from "@/components/evidence/PaperPeel";

/** Collapsible integration guide, framed as a paper-peel disclosure so the
 *  affordance reads as a control, not a heading. */
export function AgentIntegrationDetails({ children }: { children: ReactNode }) {
  return (
    <PaperPeel
      label="Connect these tools to your agent"
      hintClosed="Open the guide"
      hintOpen="Fold back"
      surface="agents"
      section="integration_details"
    >
      {children}
    </PaperPeel>
  );
}
