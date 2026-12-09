"use client";

import { useId, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { DitherAvatar } from "@/components/dither-kit";
import { track } from "@/lib/track";
import type { ReportExampleData } from "@/lib/report-examples";
import { ReportLink } from "./ReportLink";
import { HomeDoorLink } from "./HomeDoorLink";
import { DitherDissolve } from "./DitherDissolve";
import { useDragIndex } from "@/components/evidence/useDragIndex";
import { EvidenceLens } from "@/components/evidence/EvidenceLens";

export function ReportExampleSwitcher({ examples }: { examples: ReportExampleData[] }) {
  const [showEvidence, setShowEvidence] = useState(false);
  const evidenceOpenedFor = useRef(new Set<string>());
  const reduce = useReducedMotion();
  const id = useId();
  const { index: selected, dragX, dragging, select, handlers } = useDragIndex(
    examples.length,
    (nextIndex, via) => {
      const next = examples[nextIndex];
      if (!next) return;
      track("artifact_deck_move", { surface: "landing_example", via, example: next.id });
      if (via === "button") track("landing_cta_click", { cta: "example_switch", example: next.id });
    },
  );
  const example = examples[selected] ?? examples[0];
  if (!example) return null;

  function selectExample(index: number) {
    select(index, "button");
  }

  function toggleEvidence() {
    setShowEvidence((value) => {
      const next = !value;
      if (next && example && !evidenceOpenedFor.current.has(example.id)) {
        evidenceOpenedFor.current.add(example.id);
        track("evidence_open", { surface: "landing_example" });
      }
      return next;
    });
  }

  return (
    <div className="relative">
      {/* Next filing peeking behind the active sheet */}
      {examples.length > 1 && (
        <div
          aria-hidden="true"
          className="artifact-deck__sheet absolute inset-x-1.5 -bottom-1.5 top-2.5 rotate-[0.5deg] rounded-2xl"
        />
      )}
    <article
      aria-label="Example report"
      className="paper-doc l-brackets relative min-w-0 touch-pan-y rounded-2xl p-6 sm:p-10"
      style={{
        transform: dragX ? `translateX(${dragX * 0.35}px) rotate(${dragX * 0.015}deg)` : undefined,
        transition: dragging ? "none" : "transform 240ms ease-out",
      }}
      {...handlers}
    >
      {/* Deck position + affordance hint */}
      {examples.length > 1 && (
        <div className="mb-4 flex justify-end font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--paper-muted)]">
          {String(selected + 1).padStart(2, "0")} / {String(examples.length).padStart(2, "0")} · drag or ← →
        </div>
      )}
      {/* One featured finding */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={example.id}
          initial={{ opacity: 0, y: reduce ? 0 : 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: reduce ? 0 : -8, transition: { duration: reduce ? 0.01 : 0.15, ease: "easeIn" } }}
          transition={{ duration: reduce ? 0.01 : 0.3, ease: "easeOut" }}
          className="min-h-[14rem]"
        >
          <div className="flex items-center gap-3">
            <DitherAvatar name={example.name} size={34} animate={false} className="shrink-0 rounded-md" />
            <div className="min-w-0">
              <p className="text-sm font-semibold">{example.name}</p>
              <p className="font-mono text-[11px] text-[var(--paper-muted)]">
                {example.source === "snapshot" ? "Snapshot data" : "Public data"}
                {" · "}{new Date(example.observedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}
              </p>
            </div>
          </div>
          <EvidenceLens
            surface="landing_example"
            toggleLabel="X-ray proof"
            surfaceContent={
              <>
                <h2 className="mt-6 max-w-[26ch] pt-11 text-2xl font-bold leading-[1.1] tracking-tight sm:text-3xl">
                  {example.headline}
                </h2>
                <p className="mt-4 max-w-[62ch] text-sm leading-relaxed text-[var(--paper-muted)] sm:text-[15px]">
                  {example.summary}
                </p>
              </>
            }
            evidenceContent={
              <div className="flex h-full flex-col justify-center gap-2 rounded-xl border border-[var(--paper-line)] bg-[var(--paper-raised)] p-5 pt-11">
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--paper-accent)]">
                  Filed evidence — {example.name}
                </p>
                <dl className="grid grid-cols-3 gap-3">
                  {[
                    ["Listings", example.listings.toLocaleString("en-US")],
                    ["USD rewards", `$${example.usdRewards.toLocaleString("en-US", { maximumFractionDigits: 0 })}`],
                    ["Submissions", example.submissions.toLocaleString("en-US")],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className="font-mono text-[9px] uppercase tracking-[0.16em] text-[var(--paper-muted)]">{label}</dt>
                      <dd className="mt-1 font-display text-lg font-bold tabular-nums text-[var(--paper-ink)]">{value}</dd>
                    </div>
                  ))}
                </dl>
                <p className="font-mono text-[10px] text-[var(--paper-muted)]">
                  Observed {new Date(example.observedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })} · receipt{" "}
                  <span className="text-[var(--paper-ink)]">{example.receiptHash.slice(0, 10)}…{example.receiptHash.slice(-8)}</span>
                </p>
                <p className="text-[11px] leading-relaxed text-[var(--paper-muted)]">
                  {example.evidenceNote} Unsigned integrity evidence; does not prove source truth.
                </p>
              </div>
            }
          />
        </motion.div>
      </AnimatePresence>
      <p className="sr-only" role="status">{example.name} report selected</p>

      {/* Evidence — the numbers behind the finding */}
      <div className="mt-8 border-t border-[var(--paper-line)] pt-5">
        <button
          type="button"
          aria-expanded={showEvidence}
          aria-controls={`${id}-evidence`}
          onClick={toggleEvidence}
          className="inline-flex min-h-11 items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-[var(--paper-muted)] hover:text-[var(--paper-ink)]"
        >
          Evidence <span aria-hidden="true">{showEvidence ? "−" : "+"}</span>
        </button>
        <div id={`${id}-evidence`} hidden={!showEvidence}>
          <dl className="mt-3 grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-[var(--paper-line)] bg-[var(--paper-line)] sm:grid-cols-3">
            {[
              ["Listings", example.listings.toLocaleString("en-US")],
              ["USD rewards", `$${example.usdRewards.toLocaleString("en-US", { maximumFractionDigits: 0 })}`],
              ["Submissions", example.submissions.toLocaleString("en-US")],
            ].map(([label, value]) => (
              <div key={label} className="bg-[var(--paper-raised)] px-5 py-4">
                <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--paper-muted)]">{label}</dt>
                <dd className="mt-2 font-display text-2xl font-bold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 max-w-[64ch] text-xs leading-relaxed text-[var(--paper-muted)]">{example.evidenceNote}</p>
        </div>
      </div>

      {/* Compact integrity marker — the artifact is checkable, not just illustrative. */}
      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--paper-line)] pt-4 text-xs">
        <span className="font-mono uppercase tracking-[0.16em] text-[var(--paper-muted)]">Integrity receipt</span>
        <span className="font-mono text-[var(--paper-ink)]" title={example.receiptHash}>
          {example.receiptHash.slice(0, 10)}…{example.receiptHash.slice(-8)}
        </span>
        <HomeDoorLink
          href={`/verify?report=${encodeURIComponent(example.href)}`}
          door="verify"
          className="inline-flex min-h-8 items-center font-medium text-[var(--paper-accent)] hover:underline"
        >
          Check evidence →
        </HomeDoorLink>
      </div>

      {/* Index of organizations + report link */}
      <div className="mt-6 flex flex-col items-start gap-4 border-t border-[var(--paper-line)] pt-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2" aria-label="Choose an example organization">
          {examples.map((item, index) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={selected === index}
              aria-label={`Show ${item.name} report`}
              onClick={() => selectExample(index)}
              className={`min-h-11 rounded-md border px-3.5 text-sm transition-colors ${
                selected === index
                  ? "border-[var(--paper-ink)] bg-[var(--paper-ink)] text-[var(--paper)]"
                  : "border-[var(--paper-line)] bg-[var(--paper-raised)] text-[var(--paper-muted)] hover:border-[var(--paper-ink)] hover:text-[var(--paper-ink)]"
              }`}
            >
              {item.name.replace("Superteam ", "")}
            </button>
          ))}
        </div>
        <ReportLink href={example.href} cta="example" className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap text-sm font-semibold text-[var(--paper-accent)] hover:underline">
          Read the full report →
        </ReportLink>
      </div>
      <DitherDissolve trigger={selected} />
    </article>
    </div>
  );
}
