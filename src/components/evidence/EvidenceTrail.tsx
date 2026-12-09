import { EvidenceLink } from "./EvidenceLink";

export type EvidenceTrailStage = "observe" | "compute" | "seal" | "check";

export interface EvidenceTrailProps {
  active: EvidenceTrailStage;
  observeHref?: string;
  observeLabel?: string;
  computeHref?: string;
  computeLabel?: string;
  sealLabel?: string;
  sealHref?: string;
  checkHref?: string;
  checkLabel?: string;
  className?: string;
}

/**
 * Compact continuity bar that places the current page inside the four-stage
 * evidence loop: Observe -> Compute -> Seal -> Check. Stages with an href are
 * links through the veil; the active stage is marked `aria-current="step"`.
 */
export function EvidenceTrail({
  active,
  observeHref,
  observeLabel = "Observe",
  computeHref,
  computeLabel = "Compute",
  sealLabel = "Seal",
  sealHref,
  checkHref,
  checkLabel = "Check",
  className = "",
}: EvidenceTrailProps) {
  const stages = [
    { id: "observe" as const, index: "01", label: observeLabel, href: observeHref },
    { id: "compute" as const, index: "02", label: computeLabel, href: computeHref },
    { id: "seal" as const, index: "03", label: sealLabel, href: sealHref },
    { id: "check" as const, index: "04", label: checkLabel, href: checkHref },
  ];

  return (
    <nav
      aria-label="Evidence loop"
      className={`overflow-x-auto border-b border-[var(--border)] pb-3 ${className}`}
    >
      <ol className="flex min-w-max items-baseline gap-x-3 font-mono text-[10px] uppercase tracking-[0.18em]">
        {stages.map((stage, i) => {
          const isActive = stage.id === active;
          const label = (
            <>
              <span className="text-[var(--text-muted)]">{stage.index}</span>{" "}
              <span className={isActive ? "font-semibold text-[var(--accent)]" : undefined}>
                {stage.label}
              </span>
            </>
          );
          return (
            <li key={stage.id} className="flex items-baseline gap-3">
              {i > 0 && <span aria-hidden="true" className="text-[var(--border)]">·</span>}
              {stage.href && !isActive && (stage.href.startsWith("http://") || stage.href.startsWith("https://")) ? (
                <a
                  href={stage.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="whitespace-nowrap text-[var(--text-muted)] no-underline transition-colors hover:text-[var(--text)]"
                >
                  {label}
                </a>
              ) : stage.href && !isActive ? (
                <EvidenceLink
                  href={stage.href}
                  className="whitespace-nowrap text-[var(--text-muted)] no-underline transition-colors hover:text-[var(--text)]"
                >
                  {label}
                </EvidenceLink>
              ) : (
                <span
                  aria-current={isActive ? "step" : undefined}
                  className={`whitespace-nowrap ${isActive ? "" : "text-[var(--text-muted)]"}`}
                >
                  {label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
