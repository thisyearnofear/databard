"use client";

import { useState } from "react";
import { track } from "@/lib/track";

/**
 * Registry receipt seal — short hash + copy + link to the checkable JSON
 * record on the Convex deployment. Used on public findings surfaces.
 */
export function FindingReceipt({
  hash,
  slug,
  kind,
  surface,
}: {
  hash: string;
  slug: string;
  kind: string;
  surface: string;
}) {
  const [copied, setCopied] = useState(false);
  const site = process.env.NEXT_PUBLIC_CONVEX_SITE_URL;
  const recordHref = site
    ? `${site.replace(/\/$/, "")}/registry/findings?kind=${encodeURIComponent(kind)}&slug=${encodeURIComponent(slug)}`
    : null;

  async function copyHash() {
    try {
      await navigator.clipboard.writeText(hash);
      setCopied(true);
      track("verification_copy_hash", { surface, slug });
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
      <span>
        registry receipt{" "}
        <span className="text-[var(--text)]">{hash.slice(0, 10)}…{hash.slice(-8)}</span>
      </span>
      <button
        type="button"
        onClick={copyHash}
        className="cursor-pointer text-[var(--accent)] hover:underline"
      >
        {copied ? "copied" : "copy hash"}
      </button>
      {recordHref && (
        <a
          href={recordHref}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[var(--accent)] hover:underline"
        >
          record ↗
        </a>
      )}
    </span>
  );
}
