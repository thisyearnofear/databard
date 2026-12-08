import type { Metadata } from "next";
import Link from "next/link";
import { loadEarnListings } from "@/lib/superteam-earn";
import { listPublished, slugifySponsor } from "@/lib/editions";
import { DitherAvatar } from "@/components/dither-kit";
import { SponsorSearch } from "@/components/editions/SponsorSearch";
import { PageViewTracker } from "@/components/editions/PageViewTracker";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Public reports from the Earn economy — DataBard",
  description:
    "Dated, receipted public reports on Superteam Earn organizations — listings, rewards, submissions and the chapter race — with verification built in.",
};

interface SponsorRow {
  name: string;
  listings: number;
  usdRewards: number;
  submissions: number;
  strongestLabel: string;
}

function summarize(listings: Awaited<ReturnType<typeof loadEarnListings>>["listings"]): SponsorRow[] {
  const acc = new Map<string, Omit<SponsorRow, "strongestLabel">>();
  for (const l of listings) {
    const name = l.sponsor?.name?.trim();
    if (!name) continue;
    const row = acc.get(name) ?? { name, listings: 0, usdRewards: 0, submissions: 0 };
    row.listings += 1;
    if (l.token && ["USDC", "USDG", "USDT", "USD"].includes(l.token.toUpperCase())) {
      row.usdRewards += l.rewardAmount ?? 0;
    }
    row.submissions += l._count?.Submission ?? 0;
    acc.set(name, row);
  }
  const rows = [...acc.values()];
  const rank = (key: "listings" | "usdRewards" | "submissions") => new Map(
    [...rows].sort((a, b) => b[key] - a[key]).map((row, index) => [row.name, index + 1]),
  );
  const byListings = rank("listings");
  const byRewards = rank("usdRewards");
  const bySubmissions = rank("submissions");
  return rows.map((row) => {
    const candidates = [
      { rank: byListings.get(row.name) ?? 0, label: "listings" },
      { rank: byRewards.get(row.name) ?? 0, label: "reward volume" },
      { rank: bySubmissions.get(row.name) ?? 0, label: "builder submissions" },
    ].sort((a, b) => a.rank - b.rank);
    const best = candidates[0];
    return {
      ...row,
      strongestLabel: best.rank === 1 ? `Leads on ${best.label}` : `#${best.rank} by ${best.label}`,
    };
  }).sort((a, b) => b.listings - a.listings || b.usdRewards - a.usdRewards);
}

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function EarnIndexPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const initialQuery = typeof params.q === "string" ? params.q : "";

  let sponsors: ReturnType<typeof summarize> = [];
  let source: string | null = null;
  let observedAt: string | null = null;
  let loadError = false;
  try {
    const loaded = await loadEarnListings();
    sponsors = summarize(loaded.listings);
    source = loaded.source;
    observedAt = loaded.observedAt;
  } catch {
    loadError = true;
  }
  const published = listPublished();
  const totals = sponsors.reduce(
    (acc, row) => ({
      listings: acc.listings + row.listings,
      usdRewards: acc.usdRewards + row.usdRewards,
      submissions: acc.submissions + row.submissions,
    }),
    { listings: 0, usdRewards: 0, submissions: 0 },
  );

  return (
    <main className="report-surface enter-up min-h-screen bg-[var(--bg)] text-[var(--text)] px-4 py-10" id="main-content">
      <PageViewTracker event="earn_index_view" />
      <div className="max-w-[720px] mx-auto">
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[var(--accent)]">
          Public reports
        </p>
        <h1 className="text-[28px] sm:text-[34px] font-extrabold tracking-tight mt-2 text-balance">
          Public reports, computed from the Earn economy
        </h1>
        <p className="text-sm text-[var(--text-muted)] mt-2 leading-relaxed">
          Dated, receipted reports on Superteam Earn organizations — free to read, no wallet needed.
        </p>
        {!loadError && sponsors.length > 0 && (
          <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--border)] sm:grid-cols-4" aria-label="Earn economy summary">
            {[
              ["Organizations", sponsors.length.toLocaleString("en-US")],
              ["Listings", totals.listings.toLocaleString("en-US")],
              ["Builder submissions", totals.submissions.toLocaleString("en-US")],
              ["Observed", observedAt ? new Date(observedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "—"],
            ].map(([label, value]) => (
              <div key={label} className="bg-[var(--surface)] px-3 py-3">
                <dt className="font-mono text-[9px] uppercase tracking-[0.16em] text-[var(--text-muted)]">{label}</dt>
                <dd className="mt-1 truncate font-display text-sm font-bold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        )}
        {!loadError && sponsors.length > 0 && (
          <p className="mt-3 text-[11px] leading-relaxed text-[var(--text-muted)]">
            Stablecoin-denominated rewards total ${totals.usdRewards.toLocaleString("en-US", { maximumFractionDigits: 0 })} across the observed directory.
          </p>
        )}
        <hr className="dither-rule mt-6" aria-hidden="true" />

        <section className="mt-8" aria-labelledby="picker-title">
          <div className="flex items-baseline justify-between gap-3 mb-3">
            <h2 id="picker-title" className="text-sm font-semibold">
              Public listings directory
            </h2>
            {source && (
              <p className="font-mono text-xs text-[var(--text-muted)]">
                {source === "snapshot" ? "Snapshot data" : "Public source"}
                {observedAt
                  ? ` · observed ${new Date(observedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}`
                  : ""}
              </p>
            )}
          </div>
          {loadError ? (
            <p className="border border-[var(--border)] bg-[var(--surface)] px-5 py-6 text-sm leading-relaxed text-[var(--text-muted)]">
              The public listings directory could not be loaded right now.{" "}
              <Link href="/earn" className="text-[var(--accent)] hover:underline">
                Try again
              </Link>
              .
            </p>
          ) : (
            <SponsorSearch
              sponsors={sponsors.map((row) => ({ ...row, slug: slugifySponsor(row.name) }))}
              initialQuery={initialQuery}
            />
          )}
        </section>


        {published.length > 0 && (
          <section className="mt-8" aria-labelledby="published-title">
            <h2 id="published-title" className="text-sm font-semibold">
              Published reports
            </h2>
            <ul className="mt-3 flex flex-col gap-2">
              {published.map((p) => (
                <li key={p.slug}>
                  <Link
                    href={`/earn/${p.slug}`}
                    className="flex items-center gap-3 border border-[var(--palm)]/40 bg-[var(--palm)]/10 px-4 py-3 no-underline hover:brightness-110"
                  >
                    <DitherAvatar name={p.sponsor} size={26} className="rounded-md shrink-0" />
                    <span className="flex-1 text-sm font-medium">{p.sponsor}</span>
                    <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--palm-light)]">
                      published {new Date(p.publishedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="mt-8 text-[11px] leading-relaxed text-[var(--text-muted)]">
          Previews compute from Earn&apos;s public listings and move as new listings close.
          Publishing preserves the report computed at publication together with the evidence receipt
          — the page then shows exactly what was paid for.
        </p>
      </div>
    </main>
  );
}
