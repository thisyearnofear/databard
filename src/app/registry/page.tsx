import type { Metadata } from "next";
import Link from "next/link";
import { listFindings, type RegistryFinding } from "@/lib/convex-registry";
import { FindingReceipt } from "@/components/registry/FindingReceipt";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Public Registry — DataBard",
  description:
    "The public record of DataBard findings: every published artifact dated, receipted, and checkable — editions, probe verdicts, agent receipts, and league snapshots.",
};

const KIND_LABEL: Record<string, string> = {
  edition: "edition",
  verdict: "probe verdict",
  agent_id_receipt: "agent receipt",
  league_snapshot: "league snapshot",
  report: "report",
};

function findingHref(f: RegistryFinding): string | null {
  if (f.kind === "verdict") return `/probe/verdicts#${f.slug}`;
  if (f.kind === "edition") return `/earn/${f.slug}`;
  if (f.kind === "agent_id_receipt") return `/probe/agent-id/${f.slug}`;
  return null;
}

export default async function RegistryPage() {
  const findings = (await listFindings({ limit: 100 })) ?? [];
  const site = process.env.NEXT_PUBLIC_CONVEX_SITE_URL?.replace(/\/$/, "");

  return (
    <main className="report-surface enter-up min-h-screen bg-[var(--bg)] text-[var(--text)] px-4 py-10" id="main-content">
      <div className="max-w-[720px] mx-auto">
        <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--accent)]">
          Public accounting — the registry
        </p>
        <h1 className="text-[28px] sm:text-[34px] font-extrabold tracking-tight mt-2">
          Findings on record
        </h1>
        <p className="text-sm text-[var(--text-muted)] mt-2">
          Every published DataBard artifact lands here: dated, receipted, and
          checkable. Each row carries a SHA-256 receipt over its canonical
          payload — integrity evidence, not a claim of source truth.
          {site && (
            <>
              {" "}
              Machine-readable:{" "}
              <a
                href={`${site}/registry/findings`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--accent)] hover:underline"
              >
                /registry/findings ↗
              </a>
            </>
          )}
        </p>

        {findings.length === 0 ? (
          <p className="mt-10 text-sm text-[var(--text-muted)]">
            No findings on record yet — or the registry is unreachable. Published
            verdicts and editions appear here as they ship.
          </p>
        ) : (
          <ul className="mt-8 divide-y divide-[var(--border)] border-y border-[var(--border)]">
            {findings.map((f) => {
              const href = findingHref(f);
              return (
                <li key={f._id ?? `${f.kind}-${f.slug}`} className="py-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--text-muted)]">
                      {KIND_LABEL[f.kind] ?? f.kind} · {f.subject}
                    </p>
                    <p className="font-mono text-[10px] text-[var(--text-muted)]">
                      {new Date(f.publishedAt).toISOString().slice(0, 10)}
                    </p>
                  </div>
                  <p className="mt-1 text-sm font-medium">
                    {href ? (
                      <Link href={href} className="text-[var(--text)] no-underline hover:text-[var(--accent)]">
                        {f.title}
                      </Link>
                    ) : (
                      f.title
                    )}
                  </p>
                  <p className="mt-1.5">
                    <FindingReceipt
                      hash={f.receiptHash}
                      slug={f.slug}
                      kind={f.kind}
                      surface="registry"
                    />
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}
