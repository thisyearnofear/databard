import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AgentIdReceiptDetailView } from "@/components/probe/AgentIdReceiptDetailView";
import { getAgentIdReceipt } from "@/lib/agent-id-receipts";
import { recordEvent } from "@/lib/events";

export const dynamic = "force-dynamic";

const PUBLIC_BASE = (process.env.NEXT_PUBLIC_URL || "https://databard.persidian.com").replace(/\/$/, "");

export async function generateMetadata({
  params,
}: {
  params: Promise<{ service: string }>;
}): Promise<Metadata> {
  const { service } = await params;
  const receipt = await getAgentIdReceipt(service);
  if (!receipt) return { title: "Agent ID receipt — DataBard Probe" };
  const title = `${receipt.service} scored ${receipt.score} — DataBard Probe receipt`;
  const description = `${receipt.statusLabel} median-of-${receipt.evidence.measurement.sampleCount ?? 1} MCP interface-health receipt. Evidence hash ${receipt.contentHash.slice(0, 12)}…; tools/list evidence only, not paid-output correctness.`;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: `${PUBLIC_BASE}/probe/agent-id/${receipt.slug}`,
      images: [{ url: `${PUBLIC_BASE}/api/og/agent-id?service=${receipt.slug}`, width: 1200, height: 630, alt: `${receipt.service} probe receipt — score ${receipt.score}` }],
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function AgentIdReceiptPage({
  params,
}: {
  params: Promise<{ service: string }>;
}) {
  const { service } = await params;
  const receipt = await getAgentIdReceipt(service);
  if (!receipt) notFound();
  void recordEvent("agent_id_receipt_view", { service: receipt.slug });

  return (
    <main
      className="report-surface enter-up min-h-screen bg-[var(--bg)] px-4 py-10 text-[var(--text)]"
      id="main-content"
      data-evidence-subject={receipt.subjectUri}
      data-evidence-hash={receipt.evidenceHash}
      data-evidence-observed={new Date(receipt.checkedAt * 1000).toISOString()}
      data-evidence-source={receipt.evidence.subject.endpoint}
    >
      <div className="mx-auto max-w-[720px]">
        <AgentIdReceiptDetailView receipt={receipt} publicBase={PUBLIC_BASE} />
      </div>
    </main>
  );
}
