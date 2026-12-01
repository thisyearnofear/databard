import { NextRequest, NextResponse } from "next/server";
import { getAgentIdReceipt } from "@/lib/agent-id-receipts";
import { scoreTone, type ScoreTone } from "@/lib/product/score-tone";

/**
 * GET /api/probe/agent-id-badge/{service} — shields-style SVG badge for the
 * BNB Agent ID receipt pages. Server-rendered SVG cannot inherit app CSS vars,
 * so this route owns its raw badge colors.
 */

const BADGE_HEX: Record<ScoreTone, string> = {
  good: "#22c55e",
  warn: "#eab308",
  bad: "#ef4444",
};
const GREY = "#9ca3af";

function renderBadge(label: string, value: string, color: string): string {
  const charW = 6.5;
  const pad = 10;
  const labelW = Math.ceil(label.length * charW) + pad * 2;
  const valueW = Math.ceil(value.length * charW) + pad * 2;
  const total = labelW + valueW;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${total}" height="20" role="img" aria-label="${label}: ${value}">
  <linearGradient id="s" x2="0" y2="100%"><stop offset="0" stop-color="#bbb" stop-opacity=".1"/><stop offset="1" stop-opacity=".1"/></linearGradient>
  <clipPath id="r"><rect width="${total}" height="20" rx="3" fill="#fff"/></clipPath>
  <g clip-path="url(#r)">
    <rect width="${labelW}" height="20" fill="#555"/>
    <rect x="${labelW}" width="${valueW}" height="20" fill="${color}"/>
    <rect width="${total}" height="20" fill="url(#s)"/>
  </g>
  <g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11">
    <text x="${labelW / 2}" y="14">${label}</text>
    <text x="${labelW + valueW / 2}" y="14">${value}</text>
  </g>
</svg>`;
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ service: string }> },
) {
  try {
    const { service } = await params;
    const receipt = await getAgentIdReceipt(service);
    const svg = !receipt
      ? renderBadge("Probe receipt", "not indexed", GREY)
      : !receipt.hashVerified
        ? renderBadge("Probe receipt", "hash mismatch", BADGE_HEX.bad)
        : renderBadge("Probe receipt", `${receipt.score} · ${receipt.statusLabel}`, BADGE_HEX[scoreTone(receipt.score)]);

    return new NextResponse(svg, {
      headers: {
        "Content-Type": "image/svg+xml",
        "Cache-Control": "public, max-age=600, s-maxage=600",
      },
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    );
  }
}
