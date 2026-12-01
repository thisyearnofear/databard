import type { Metadata } from "next";
import { AgentIdIndexView } from "@/components/probe/AgentIdIndexView";
import { AGENT_ID_UNMEASURED_PROJECTS, getAgentIdReceipts } from "@/lib/agent-id-receipts";
import { recordEvent } from "@/lib/events";
import { loadProbeRequestLoopState } from "@/lib/probe-request-store";

export const dynamic = "force-dynamic";

const PUBLIC_BASE = (process.env.NEXT_PUBLIC_URL || "https://databard.persidian.com").replace(/\/$/, "");

export async function generateMetadata(): Promise<Metadata> {
  const receipts = await getAgentIdReceipts();
  const description = `${receipts.length} Agent ID ecosystem MCP services measured with median-of-5 interface-health receipts — hash-linked evidence, honest unmeasured labels, and a verified BNB receipt registry.`;
  return {
    title: "Agent ID Service Receipts — DataBard Probe",
    description,
    openGraph: {
      title: "Agent ID Service Receipts",
      description,
      url: `${PUBLIC_BASE}/probe/agent-id`,
      images: [{ url: `${PUBLIC_BASE}/api/og/agent-id`, width: 1200, height: 630, alt: "Measured Agent ID service receipts — scores, latency, sha256 evidence" }],
    },
    twitter: { card: "summary_large_image", title: "Agent ID Service Receipts — DataBard Probe", description },
  };
}

export default async function AgentIdIndexPage() {
  const [receipts, requestLoopState] = await Promise.all([getAgentIdReceipts(), loadProbeRequestLoopState()]);
  void recordEvent("agent_id_index_view", { measured: String(receipts.length) });

  return (
    <main className="report-surface enter-up min-h-screen bg-[var(--bg)] px-4 py-10 text-[var(--text)]" id="main-content">
      <div className="mx-auto max-w-[720px]">
        <AgentIdIndexView receipts={receipts} unmeasured={AGENT_ID_UNMEASURED_PROJECTS} requestLoop={requestLoopState.records} />
      </div>
    </main>
  );
}
