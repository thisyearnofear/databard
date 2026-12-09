"use client";

import { EvidenceLens } from "@/components/evidence/EvidenceLens";

const VERDICT_RULES = [
  ["safe_to_pay", "Interface gate verified; paid output still not guaranteed."],
  ["caution", "Some evidence present; missing or weak checks remain."],
  ["avoid", "Checks failed or contradicted the claim."],
  ["unknown", "Not enough evidence to place the service."],
] as const;

/** X-ray lens over the machine contract: hovering (or pinning) reveals the
 *  verdict taxonomy and the non-endorsement boundary over the JSON shape. */
export function AgentContractLens({ children }: { children: React.ReactNode }) {
  return (
    <EvidenceLens
      surface="agents_contract"
      toggleLabel="X-ray verdict rules"
      surfaceContent={children}
      evidenceContent={
        <div className="flex h-full flex-col justify-center gap-2 p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--accent)]">
            Verdict taxonomy — evidence-scoped
          </p>
          <ul className="grid gap-1.5">
            {VERDICT_RULES.map(([verdict, rule]) => (
              <li key={verdict} className="flex flex-wrap items-baseline gap-x-3 text-xs">
                <code className="font-mono font-semibold text-[var(--text)]">{verdict}</code>
                <span className="text-[var(--text-muted)]">{rule}</span>
              </li>
            ))}
          </ul>
          <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
            A verdict is never a universal endorsement; integrity, payment, and on-chain anchoring are separate claims.
          </p>
        </div>
      }
    />
  );
}
