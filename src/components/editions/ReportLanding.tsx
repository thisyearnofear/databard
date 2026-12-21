import Link from "next/link";
import { PersidianLinks } from "./PersidianLinks";
import { cache, Suspense } from "react";
import { EARN_REPORT_VERSION, loadEarnListings } from "@/lib/superteam-earn";
import { buildReportExamples } from "@/lib/report-examples";
import { buildEarnSeries, seedFromString } from "@/lib/dither-field";
import { ReportLink } from "./ReportLink";
import { ReportExampleSwitcher } from "./ReportExampleSwitcher";
import { EarnReportSearch } from "./EarnReportSearch";
import { DitherField } from "./DitherField";
import { HomeDoorLink } from "./HomeDoorLink";
import { PixelIcon } from "@/components/dither-kit";
import { EvidenceSeam } from "@/components/evidence/EvidenceSeam";
import { EvidenceGlyphMark } from "@/components/evidence/EvidenceGlyphMark";
import { EvidenceStage } from "@/components/evidence/EvidenceStage";
import { EvidenceLink } from "@/components/evidence/EvidenceLink";

/** Load the dataset once and derive the deterministic landscape arguments. */
async function loadLandscapeArgs() {
  const loaded = await loadEarnListings();
  const series = buildEarnSeries(loaded.listings, new Date());
  if (series.every((v) => v === 0)) return null;
  return { series, seed: seedFromString(`${loaded.observedAt}:${series.join(",")}`) };
}

/** The hero landscape: grown from the live dataset, identical for the same data. */
async function HeroLandscape() {
  try {
    const args = await loadLandscapeArgs();
    if (!args) return null;
    return <DitherField series={args.series} seed={args.seed} className="h-full w-full" />;
  } catch {
    return null;
  }
}

const loadHomeExamples = cache(async () => {
  const loaded = await loadEarnListings();
  return buildReportExamples(loaded, new Date().toISOString());
});

async function ReportExample() {
  try {
    const examples = await loadHomeExamples();
    if (examples.length) return <ReportExampleSwitcher examples={examples} />;
  } catch {}
  return (
    <article aria-label="Example report" className="enter-up paper-doc l-brackets rounded-2xl p-6 sm:p-10">
      <p className="text-sm text-[var(--paper-muted)]">The example report is temporarily unavailable.</p>
      <Link href="/superteam" className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-[var(--paper-accent)] hover:underline">Read the full report →</Link>
    </article>
  );
}

/** The seam between the proof strip and the loop, typeset with the example's receipt hash. */
async function LandingEvidenceSeam() {
  let receiptHash: string | undefined;
  try {
    receiptHash = (await loadHomeExamples())[0]?.receiptHash;
  } catch {}
  return (
    <EvidenceSeam
      seed={seedFromString(receiptHash ?? "databard-home-seam")}
      hash={receiptHash}
      label="Receipt boundary"
    />
  );
}

async function VerificationProofStrip() {
  try {
    const example = (await loadHomeExamples())[0];
    if (!example) return null;
    const observed = new Date(example.observedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
    const items = [
      ["Observed", observed],
      ["Computation", `deterministic v${EARN_REPORT_VERSION}`],
      ["Receipt", `${example.receiptHash.slice(0, 10)}…${example.receiptHash.slice(-8)}`],
      ["Verification", "open"],
    ] as const;
    return (
      <dl className="grid gap-px overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--border)] sm:grid-cols-4" aria-label="Evidence properties">
        {items.map(([label, value]) => (
          <div key={label} className="bg-[var(--surface)] px-4 py-3">
            <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--text-muted)]">{label}</dt>
            <dd className="mt-1 truncate font-mono text-sm font-semibold" title={value}>{value}</dd>
          </div>
        ))}
      </dl>
    );
  } catch {
    return null;
  }
}

function SectionHeading({ kicker, title, children }: { kicker: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="max-w-[680px]">
      <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[var(--accent)]">{kicker}</p>
      <h2 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">{title}</h2>
      {children && <p className="mt-4 text-sm leading-relaxed text-[var(--text-muted)] sm:text-base">{children}</p>}
    </div>
  );
}

const evidenceSteps = [
  {
    icon: "folder",
    title: "Observe public inputs",
    body: "The report names its source, observation date, denominator, and known attribution limits before asking for trust.",
  },
  {
    icon: "chart",
    title: "Compute deterministically",
    body: "Rankings, totals, and comparisons are computed from the stated input set rather than written as anonymous opinion.",
  },
  {
    icon: "chain",
    title: "Seal the artifact",
    body: "The evidence receipt hashes the input claims and computed result. Unsigned receipts are labelled as integrity evidence, not issuer proof.",
  },
  {
    icon: "check",
    title: "Check it yourself",
    body: "Anyone can open the verification surface, paste the report or receipt, and see exactly which checks pass, fail, or are unavailable.",
  },
] as const;

const doors = [
  {
    door: "reports",
    href: "/earn",
    icon: "book",
    title: "Read the public record",
    body: "For sponsors, ecosystem operators, builders, and researchers who need a dated account of what public data shows.",
    action: "Browse reports",
  },
  {
    door: "agents",
    href: "/agents",
    icon: "shell",
    title: "Give agents evidence tools",
    body: "For agent developers who need machine-callable checks before a service, dataset, or claim is relied on.",
    action: "Open agent tools",
  },
  {
    door: "connect",
    href: "/?start=connect&workspace=teams",
    icon: "plug",
    title: "Connect your own data",
    body: "For data teams who want the same synthesis loop pointed at a warehouse, protocol, or operating dataset.",
    action: "Start privately",
  },
] as const;

const stakeholders = [
  ["Sponsors", "See whether public listings, rewards, and builder demand support the story you tell externally.", "/earn"],
  ["Ecosystem operators", "Use dated reports as public accounting rather than screenshots, anecdotes, or manually assembled spreadsheets.", "/superteam"],
  ["Builders", "Compare reward volume with actual submission pressure before choosing where to spend scarce time.", "/earn"],
  ["Agent developers", "Inspect service evidence before payment or dependence, with scope limits stated plainly.", "/agents"],
  ["Data teams", "Turn a private source into a repeatable analysis loop without pretending private data is public evidence.", "/?start=connect&workspace=teams"],
  ["Skeptics", "Check the artifact, the method, and what the receipt does not prove. Disagreement is a valid use case.", "/verify"],
] as const;

export function ReportLanding() {
  return (
    <main className="report-surface relative bg-[var(--bg)]" id="main-content">
      <div className="mx-auto max-w-[1160px] px-5">

        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-[var(--border)] py-3 font-mono text-[10px] uppercase tracking-[0.22em] text-[var(--text-muted)]">
          <span>DataBard · Public evidence desk</span>
          {/* Cellular dossier masthead — decorative twin of the readable h1. */}
          <EvidenceGlyphMark text="PUBLIC ACCOUNTING" tone="accent" height={30} className="w-56 max-w-full" />
        </div>

        {/* Hero — the category, then the artifact. */}
        <section className="relative isolate overflow-hidden py-14 md:py-20">
          <div
            className="pointer-events-none absolute inset-0 opacity-35 [mask-image:linear-gradient(to_right,transparent_0%,black_46%)]"
            aria-hidden="true"
          >
            <Suspense fallback={null}>
              <HeroLandscape />
            </Suspense>
          </div>
          <div className="relative grid gap-10 md:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] md:items-center">
            <div className="min-w-0">
              <p className="enter-up inline-flex items-center gap-2 border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--text-muted)]">
                <PixelIcon name="chain" size={12} className="text-[var(--accent)]" />
                Dated · receipted · checkable
              </p>
              <h1 className="enter-up mt-5 text-4xl font-bold leading-[1.02] tracking-tight sm:text-6xl">
                Public accounting you can check.
              </h1>
              <p className="enter-up enter-delay-2 mt-6 max-w-[46ch] text-base leading-relaxed text-[var(--text-muted)] md:text-lg">
                DataBard turns public data into dated, receipted findings — reports people can share and evidence tools agents can call before money moves.
              </p>
              <div className="enter-up enter-delay-3 mt-8">
                <EarnReportSearch />
                <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
                  <HomeDoorLink href="/earn" door="reports" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-vivid)]">
                    Browse public reports
                    <PixelIcon name="arrowUpRight" size={12} />
                  </HomeDoorLink>
                  <HomeDoorLink href="/verify" door="verify" className="inline-flex min-h-11 items-center text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text)]">
                    Check the evidence →
                  </HomeDoorLink>
                </div>
              </div>
            </div>

            <div id="filings" className="paper-stage scroll-mt-24">
              <div className="paper-stack">
                <Suspense
                  fallback={
                    <article aria-label="Example report" aria-busy="true" className="enter-up paper-doc l-brackets rounded-2xl p-6 sm:p-10">
                      <p className="text-sm text-[var(--paper-muted)]">Loading the example report…</p>
                      <Link href="/superteam" className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-[var(--paper-accent)] hover:underline">Read the full report →</Link>
                    </article>
                  }
                >
                  <ReportExample />
                </Suspense>
              </div>
            </div>
          </div>
          <div className="relative mt-10">
            <Suspense fallback={null}>
              <VerificationProofStrip />
            </Suspense>
          </div>
        </section>

        <Suspense fallback={null}>
          <LandingEvidenceSeam />
        </Suspense>

        {/* Evidence loop — one continuous ledger strip, not a card rack. */}
        <EvidenceStage>
        <section className="border-t border-[var(--border)] py-14" aria-labelledby="evidence-loop">
          <SectionHeading kicker="The loop" title="A finding is not finished until its evidence boundary is visible.">
            DataBard does not ask a visitor to confuse integrity, reproducibility, issuer identity, source truth, and on-chain anchoring. The interface separates those claims instead of hiding them in the word “verified”.
          </SectionHeading>
          <ol className="mt-10 grid border-y border-[var(--border)] md:grid-cols-4 md:divide-x md:divide-[var(--border)]">
            {evidenceSteps.map((step, index) => {
              const cell = (
                <>
                  <div className="flex items-baseline justify-between gap-3 font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--text-muted)]">
                    <span>{String(index + 1).padStart(2, "0")}</span>
                    <PixelIcon name={step.icon} size={14} className="text-[var(--accent)]" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold">
                    {step.title}
                    {index === evidenceSteps.length - 1 && (
                      <span aria-hidden="true" className="text-[var(--accent)]"> →</span>
                    )}
                  </h3>
                  <p className="mt-3 text-xs leading-relaxed text-[var(--text-muted)]">{step.body}</p>
                </>
              );
              return (
                <li key={step.title} className="border-b border-[var(--border)] md:border-b-0">
                  {index === evidenceSteps.length - 1 ? (
                    <EvidenceLink href="/verify" transition="receipt-scan" className="block px-5 py-6 transition-colors hover:bg-[var(--surface)]">
                      {cell}
                    </EvidenceLink>
                  ) : (
                    <div className="px-5 py-6">{cell}</div>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
        </EvidenceStage>

        {/* Front doors */}
        <EvidenceStage delay={40}>
        <section id="divisions" className="scroll-mt-24 border-t border-[var(--border)] py-14" aria-labelledby="front-doors">
          <SectionHeading kicker="Two front doors, one engine" title="Choose the surface that matches the decision.">
            The report door is optimized for human judgement. The agent door is optimized for programmatic pre-payment checks. Both are evidence products, not separate companies.
          </SectionHeading>
          <div className="mt-8 grid gap-4 lg:grid-cols-3">
            {doors.map((door) => (
              <article key={door.title} className="group border border-[var(--border)] bg-[var(--surface)] p-6 transition-colors hover:border-[var(--accent)]/50">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--accent)]/12 text-[var(--accent)]">
                  <PixelIcon name={door.icon} size={17} />
                </span>
                <h3 className="mt-5 text-lg font-semibold">{door.title}</h3>
                <p className="mt-3 min-h-20 text-sm leading-relaxed text-[var(--text-muted)]">{door.body}</p>
                <HomeDoorLink href={door.href} door={door.door} className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--accent)] hover:text-[var(--accent-light)]">
                  {door.action}
                  <PixelIcon name="arrowUpRight" size={12} />
                </HomeDoorLink>
              </article>
            ))}
          </div>
        </section>
        </EvidenceStage>

        {/* Stakeholder decision index — every row is a real destination. */}
        <EvidenceStage delay={60}>
        <section className="border-t border-[var(--border)] py-14" aria-labelledby="stakeholders">
          <SectionHeading kicker="Who it serves" title="Different stakeholders, same evidentiary standard.">
            The product is useful precisely because each reader can inspect the claim at the level of their own decision.
          </SectionHeading>
          <ol className="mt-10 grid gap-x-10 border-t border-[var(--border)] md:grid-cols-2">
            {stakeholders.map(([title, body, href]) => (
              <li key={title}>
                <EvidenceLink
                  href={href}
                  className="group flex items-baseline justify-between gap-6 border-b border-[var(--border)] py-5 transition-colors hover:bg-[var(--surface)]/60"
                >
                  <span className="min-w-0">
                    <span className="text-sm font-semibold group-hover:text-[var(--accent)]">{title}</span>
                    <span className="mt-2 block text-xs leading-relaxed text-[var(--text-muted)]">{body}</span>
                  </span>
                  <PixelIcon name="arrowUpRight" size={13} className="shrink-0 self-center text-[var(--text-muted)] transition-colors group-hover:text-[var(--accent)]" />
                </EvidenceLink>
              </li>
            ))}
          </ol>
        </section>
        </EvidenceStage>

        {/* Verification invitation. */}
        <EvidenceStage delay={80}>
        <section className="border-t border-[var(--border)] py-14" aria-labelledby="check-evidence">
          <div className="l-brackets relative grid gap-8 border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 lg:grid-cols-[1fr_auto] lg:items-center">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[var(--accent)]">Verify</p>
              <h2 className="mt-3 text-2xl font-bold tracking-tight">Do not take the receipt’s word for it.</h2>
              <p className="mt-4 max-w-[66ch] text-sm leading-relaxed text-[var(--text-muted)]">
                Paste a report link, evidence receipt, receipt hash, or supported transaction signature. DataBard will show which evidence checks passed, which failed, and which are not claimed — including the difference between artifact integrity and truth at the source.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <HomeDoorLink href="/verify" door="verify" className="inline-flex min-h-11 items-center rounded-full bg-[var(--accent)] px-5 py-3 text-sm font-semibold text-white hover:bg-[var(--accent-vivid)]">
                Open verification
              </HomeDoorLink>
              <ReportLink href="/?start=connect&workspace=protocols" cta="own_data" className="inline-flex min-h-11 items-center rounded-full border border-[var(--border)] px-5 py-3 text-sm font-medium text-[var(--text-muted)] hover:border-[var(--accent)]/50 hover:text-[var(--text)]">
                Connect a protocol
              </ReportLink>
            </div>
          </div>
        </section>
        </EvidenceStage>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] py-8 text-xs text-[var(--text-muted)]">
          <span>DataBard</span>
          <nav className="flex flex-wrap items-center gap-4" aria-label="Footer">
            <Link href="/verify" className="hover:text-[var(--text)]">Verify</Link>
            <Link href="/earn" className="hover:text-[var(--text)]">Reports</Link>
            <a href="https://github.com/thisyearnofear/databard" target="_blank" rel="noopener noreferrer" className="hover:text-[var(--text)]">GitHub</a>
            <Link href="/privacy" className="hover:text-[var(--text)]">Privacy</Link>
            <Link href="/terms" className="hover:text-[var(--text)]">Terms</Link>
          </nav>
          <PersidianLinks current="databard" enquiry="Request an evidence report" />
        </footer>
      </div>
    </main>
  );
}
