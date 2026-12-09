import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AgentHealthDemo } from "@/components/agents/AgentHealthDemo";
import { AgentsPageTracker } from "@/components/agents/AgentsPageTracker";
import { AgentIntegrationDetails } from "@/components/agents/AgentIntegrationDetails";
import { AgentContractLens } from "@/components/agents/AgentContractLens";
import { PixelIcon } from "@/components/dither-kit";
import { DitherField } from "@/components/editions/DitherField";
import { EvidenceLink } from "@/components/evidence/EvidenceLink";
import { EvidenceTrail } from "@/components/evidence/EvidenceTrail";
import { getLatestIndex } from "@/lib/marketplace-index";
import { buildMarketplaceSeries, seedFromString } from "@/lib/dither-field";

export const metadata: Metadata = {
  title: "DataBard for agents — Evidence before dependence",
  description: "Machine-callable checks for data health, service quality, marketplace conditions, and receipted public reports.",
};

/* The landscape is grown from the marketplace index, which lives in the
   server's data dir — the local build machine cannot prerender it, so read
   per request (same treatment as /probe/marketplace). */
export const dynamic = "force-dynamic";

/** The hero landscape, grown from the marketplace index it reports on. */
async function AgentsLandscape() {
  try {
    const index = await getLatestIndex();
    if (!index) return null;
    const series = buildMarketplaceSeries(index.services);
    if (!series) return null;
    return <DitherField series={series} seed={seedFromString(index.generatedAt)} className="h-full w-full" />;
  } catch {
    return null;
  }
}

export default function AgentsPage() {
  return (
    <main className="report-surface bg-[var(--bg)] px-5 py-14 sm:py-20">
      <AgentsPageTracker />
      <div className="mx-auto max-w-6xl">
        <EvidenceTrail
          active="observe"
          computeHref="/probe/agent-id"
          computeLabel="Agent ID index"
          checkHref="/verify"
          className="mb-8"
        />
        <section className="relative isolate">
          <div
            className="pointer-events-none absolute inset-x-0 -inset-y-10 opacity-40 sm:opacity-100 [mask-image:linear-gradient(to_right,transparent_0%,black_48%)]"
            aria-hidden="true"
          >
            <Suspense fallback={null}>
              <AgentsLandscape />
            </Suspense>
          </div>
          <div className="relative grid items-start gap-12 lg:grid-cols-[minmax(0,.95fr)_minmax(0,1.05fr)]">
          <div>
            <p className="enter-up font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--accent)]">DataBard for agents</p>
            <h1 className="enter-up enter-delay-1 mt-4 text-4xl font-bold leading-tight tracking-tight sm:text-5xl">Evidence before your agent depends on it</h1>
            <p className="enter-up enter-delay-2 mt-6 max-w-[46ch] text-base leading-relaxed text-[var(--text-muted)]">Choose the job: check a dataset, inspect a service before payment, read marketplace conditions, or verify a receipted report. Free previews never authorize payment.</p>
            <p className="enter-up enter-delay-2 mt-3 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--text-muted)]">Listed on OKX.AI — passed platform review, Nov 2026</p>
            <div className="enter-up enter-delay-3 mt-10 grid gap-3 sm:grid-cols-2">
              {[
                { title: "Check a service before paying", body: "Measure whether a candidate service answers its public interface.", href: "/probe", note: "Free preview", icon: "search", primary: true, transition: "agent-scan" },
                { title: "Check your own data", body: "Run a labelled sample health check before connecting a real source.", href: "#try-health-check", note: "Demo data", icon: "check", primary: false, transition: undefined },
                { title: "Verify a report or receipt", body: "Inspect evidence hashes and reproducibility before citing a finding.", href: "/verify", note: "No wallet", icon: "link", primary: false, transition: "receipt-scan" },
                { title: "Inspect marketplace health", body: "Browse measured service-interface evidence across indexed providers.", href: "/probe/marketplace", note: "Public evidence", icon: "chart", primary: false, transition: "agent-scan" },
                { title: "Open Agent ID receipts", body: "Read median-of-five public MCP interface receipts anchored on BNB Chain.", href: "/probe/agent-id", note: "Anchored receipts", icon: "chain", primary: false, transition: "agent-scan" },
              ].map((item) => (
                <EvidenceLink
                  key={item.href}
                  href={item.href}
                  transition={item.transition as "agent-scan" | "receipt-scan" | undefined}
                  className={`group rounded-xl border p-4 transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${item.primary ? "border-[var(--accent)]/60 bg-[var(--accent)]/10 sm:col-span-2" : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]/45"}`}
                >
                  <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--accent)]">
                    <PixelIcon name={item.icon as "check" | "search" | "chart" | "link" | "chain"} size={13} />
                    {item.note}
                  </span>
                  <span className="mt-2 block text-sm font-semibold transition-colors group-hover:text-[var(--accent)]">{item.title}</span>
                  <span className="mt-1 block text-xs leading-relaxed text-[var(--text-muted)]">{item.body}</span>
                </EvidenceLink>
              ))}
            </div>
            <p className="enter-up enter-delay-3 mt-3 text-xs leading-relaxed text-[var(--text-muted)]">
              Free previews check access and interface evidence; they never authorize payment or prove paid output correctness.
            </p>
          </div>
          <AgentHealthDemo />
          </div>
        </section>
        <section className="mt-12" aria-labelledby="machine-contract-title">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="machine-contract-title" className="text-lg font-bold tracking-tight">What an agent receives</h2>
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">schema-shaped example</p>
          </div>
          <AgentContractLens>
          <div className="mt-4 grid gap-px overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--border)] md:grid-cols-2">
            <div className="bg-[var(--surface)] p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">Input</p>
              <pre className="mt-3 overflow-x-auto text-xs leading-relaxed text-[var(--text)]">{`POST /api/mcp/service-score
content-type: application/json

{"query":"token security"}`}</pre>
            </div>
            <div className="bg-[var(--surface)] p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">Output shape</p>
              <pre className="mt-3 overflow-x-auto text-xs leading-relaxed text-[var(--text)]">{`{
  "ok": true,
  "verdict": "caution",
  "keyFindings": ["payment gate verified, delivery not yet verified"],
  "nextStep": "Proceed with caution…",
  "matches": [{
    "score": 72,
    "status": "healthy",
    "verification": "gate",
    "paid": false
  }]
}`}</pre>
            </div>
          </div>
          </AgentContractLens>
          <p className="mt-3 max-w-[68ch] text-xs leading-relaxed text-[var(--text-muted)]">
            Values above illustrate the response shape. Verdicts are evidence-scoped: <span className="font-mono">safe_to_pay</span>, <span className="font-mono">caution</span>, <span className="font-mono">avoid</span>, or <span className="font-mono">unknown</span> — never a universal endorsement.
          </p>
        </section>
        <hr className="dither-rule mt-16" aria-hidden="true" />
        <section className="pt-8" aria-label="Agent integration">
          <AgentIntegrationDetails>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[var(--text-muted)]">Start with discovery, then send a source configuration to the appropriate tool. The free example above uses sample data. Paid calls return a payment requirement; your agent must obtain authorization before paying and retrying.</p>
            <div className="mt-6 max-w-2xl rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">Zero to first call</p>
              <pre className="mt-3 overflow-x-auto text-xs leading-relaxed text-[var(--text)]">{`# 1. Discover the tools and schemas
curl https://databard.persidian.com/api/mcp/tools

# 2. Free health check — no credentials, labelled demo data
curl -X POST https://databard.persidian.com/api/mcp/health-check \\
  -H 'content-type: application/json' \\
  -d '{"demo":true}'

# 3. Free service-quality preview — five live A2MCP services
curl -X POST https://databard.persidian.com/api/probe/preview \\
  -H 'content-type: application/json' \\
  -d '{}'

# 4. Paid tools answer 402 with a PAYMENT-REQUIRED header;
#    your agent signs once (x402, USDT0 on X Layer) and retries.
curl -i -X POST https://databard.persidian.com/api/agent/probe \\
  -H 'content-type: application/json' \\
  -d '{"attest": true}'`}</pre>
            </div>
            <dl className="mt-6 grid gap-4 sm:grid-cols-2">
              {[
                ["Discover capabilities", "GET /api/mcp/tools", "Input and output schemas for the available tools."],
                ["Check data health", "POST /api/mcp/health-check", "Free health findings and recommended actions."],
                ["Check a service verdict", "POST /api/mcp/service-score", "Free machine-readable verdict — safe_to_pay, caution, avoid, or unknown — for any indexed service."],
                ["Marketplace briefing", "POST /api/mcp/briefing", "Paid narrative layer on top of the free verdict: quotable summary, key findings, and a two-speaker script (plus opt-in audio) for your human. {} for the whole marketplace, or scope with agentIds/query. mode:\"schema\" for the data-estate briefing. audio: none|url|inline."],
                ["Compare candidate services", "POST /api/agent/probe", "Paid comparison with a cost receipt and optional verdict anchoring."],
              ].map(([title, endpoint, description]) => (
                <div key={endpoint} className="min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5"><dt className="text-sm font-semibold">{title}</dt><dd className="mt-2 break-words font-mono text-xs text-[var(--accent)]">{endpoint}</dd><dd className="mt-3 text-sm text-[var(--text-muted)]">{description}</dd></div>
              ))}
            </dl>
            <p className="mt-5 text-sm leading-relaxed text-[var(--text-muted)]">Use the server’s payment challenge for the current price and payment instructions. The examples on this page never authorize payments. An integrity receipt, a payment receipt, and an on-chain report commitment are different records.</p>
            <div className="mt-4 flex flex-wrap gap-6"><Link href="/api/mcp/tools" className="inline-flex min-h-11 items-center text-sm text-[var(--accent)] hover:underline">Tool schemas →</Link><Link href="/llms.txt" className="inline-flex min-h-11 items-center text-sm text-[var(--accent)] hover:underline">Integration guide →</Link></div>
          </AgentIntegrationDetails>
        </section>
        <footer className="mt-12 flex flex-wrap justify-between gap-4 border-t border-[var(--border)] pt-6 text-xs text-[var(--text-muted)]"><Link href="/">DataBard</Link><div className="flex gap-5"><Link href="/earn">Public reports</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></div></footer>
      </div>
    </main>
  );
}
