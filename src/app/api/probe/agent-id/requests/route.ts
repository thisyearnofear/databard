import { NextResponse } from "next/server";
import { loadProbeRequestLoopState } from "@/lib/probe-request-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public machine-readable request-loop status. Chain requester/transaction data is already public. */
export async function GET() {
  const state = await loadProbeRequestLoopState();
  return NextResponse.json({
    generatedAt: state.generatedAt,
    latestScannedBlock: state.latestScannedBlock,
    counts: {
      queued: state.records.filter((record) => record.status === "queued").length,
      published: state.records.filter((record) => record.status === "published").length,
      rejected: state.records.filter((record) => record.status === "rejected").length,
      failed: state.records.filter((record) => record.status === "failed").length,
    },
    requests: state.records
      .slice()
      .sort((a, b) => b.lastRequestedAt - a.lastRequestedAt)
      .map((record) => ({
        subjectHash: record.subjectHash,
        subjectUri: record.subjectUri,
        endpoint: record.endpoint,
        status: record.status,
        statusReason: record.statusReason,
        totalRequests: record.totalRequests,
        uniqueRequesters: record.requesters.length,
        firstRequestedAt: record.firstRequestedAt,
        lastRequestedAt: record.lastRequestedAt,
        evidenceUri: record.evidenceUri,
        publishTx: record.publishTx,
        measuredAt: record.measuredAt,
        receiptSlug: record.receiptSlug,
        updatedAt: record.updatedAt,
      })),
  }, {
    headers: { "Cache-Control": "no-store" },
  });
}
