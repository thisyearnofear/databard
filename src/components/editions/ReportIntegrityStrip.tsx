"use client";

import Link from "next/link";
import { useState } from "react";
import type { EarnEdition } from "@/lib/superteam-earn";
import { PixelIcon } from "@/components/dither-kit";
import { track } from "@/lib/track";

export function ReportIntegrityStrip({
  edition,
  slug,
  published,
}: {
  edition: EarnEdition;
  slug: string;
  published: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const hash = edition.receipt.payloadHash;
  const verifyHref = `/verify?report=${encodeURIComponent(`/earn/${slug}`)}`;

  async function copyHash() {
    try {
      await navigator.clipboard.writeText(hash);
      setCopied(true);
      track("verification_copy_hash", { surface: "earn_report", slug });
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section
      aria-labelledby="integrity-title"
      className="l-brackets relative mt-5 border border-[var(--border)] bg-[var(--surface)] px-4 py-3 sm:px-5 sm:py-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-56">
          <p id="integrity-title" className="flex items-center gap-2 text-sm font-semibold">
            <PixelIcon name="chain" size={14} className="text-[var(--accent)]" />
            Integrity evidence
          </p>
          <p className="mt-1.5 max-w-[68ch] text-xs leading-relaxed text-[var(--text-muted)]">
            {published ? "Pinned at publication" : "Live preview"} · observed {new Date(edition.observedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })} · receipt{" "}
            <span className="font-mono text-[var(--text)]">{hash.slice(0, 10)}…{hash.slice(-8)}</span>
          </p>
          <details className="mt-1 max-w-[68ch] text-[11px] leading-relaxed text-[var(--text-muted)]">
            <summary className="cursor-pointer select-none text-[var(--text)]/75 underline decoration-[var(--border)] underline-offset-4">
              Scope and limits
            </summary>
            <p className="mt-1">
              Unsigned integrity evidence; deterministic replay depends on a retained input preimage. It does not prove source truth, authenticate the issuer, or anchor this report on-chain.
            </p>
          </details>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={copyHash}
            className="inline-flex min-h-10 items-center rounded-full border border-[var(--border)] px-4 text-xs font-medium text-[var(--text-muted)] transition-colors hover:border-[var(--accent)]/50 hover:text-[var(--text)]"
          >
            {copied ? "Copied" : "Copy receipt hash"}
          </button>
          <Link
            href={verifyHref}
            onClick={() => track("report_integrity_open", { slug, state: published ? "published" : "preview" })}
            className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-vivid)]"
          >
            Check evidence
            <PixelIcon name="arrowUpRight" size={11} />
          </Link>
        </div>
      </div>
    </section>
  );
}
