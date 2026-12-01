import { NextRequest, NextResponse } from "next/server";
import { processProbeRequestLoop } from "@/lib/probe-request-processor";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * POST /api/probe/agent-id/process — scan new ProbeRequested events and close
 * at most one request per invocation. Cron-only; the route fails closed when
 * CRON_SECRET is unset.
 */
export async function POST(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return NextResponse.json(
      { ok: false, error: "Probe request processing not configured — set CRON_SECRET" },
      { status: 503 },
    );
  }
  if (req.headers.get("x-cron-secret") !== cronSecret) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await processProbeRequestLoop({ maxSubjects: 1 });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "request-loop processing failed" },
      { status: 500 },
    );
  }
}
