import { ImageResponse } from "next/og";
import { NextRequest } from "next/server";
import { getAgentIdReceipt, getAgentIdReceipts } from "@/lib/agent-id-receipts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BG = "#0a0a0f";
const TEXT = "#e4e4ef";
const MUTED = "#8888a0";
const FAINT = "#55556a";
const BORDER = "#2a2a3a";
const ACCENT = "#7c5bf5";
const SUCCESS = "#5bf58c";
const WARNING = "#f5c842";

function scoreColor(score: number): string {
  return score >= 70 ? SUCCESS : WARNING;
}

const SHELL: React.CSSProperties = {
  width: "100%",
  height: "100%",
  display: "flex",
  flexDirection: "column",
  background: BG,
  color: TEXT,
  padding: "52px 64px",
  fontFamily: "system-ui, sans-serif",
};

/**
 * OG cards for the Agent ID receipts surface.
 * /api/og/agent-id              — the measured cohort as a receipt itemization
 * /api/og/agent-id?service=slug — one receipt, big score, evidence hash
 * Live data: new measurements appear as they are published.
 */
export async function GET(req: NextRequest) {
  const service = req.nextUrl.searchParams.get("service");

  if (service) {
    const receipt = await getAgentIdReceipt(service);
    if (receipt) {
      return new ImageResponse(
        (
          <div style={{ ...SHELL }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div style={{ display: "flex", fontSize: "18px", letterSpacing: "0.28em", textTransform: "uppercase", color: ACCENT }}>
                DataBard Probe Receipt
              </div>
              <div style={{ display: "flex", fontSize: "16px", color: MUTED, letterSpacing: "0.14em", textTransform: "uppercase" }}>
                {receipt.statusLabel}
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "flex-end", gap: "36px", marginTop: "44px" }}>
              <div style={{ display: "flex", fontSize: "150px", fontWeight: 700, lineHeight: 0.85, letterSpacing: "-0.04em", color: scoreColor(receipt.score) }}>
                {receipt.score}
              </div>
              <div style={{ display: "flex", flexDirection: "column", paddingBottom: "14px" }}>
                <div style={{ display: "flex", fontSize: "34px", fontWeight: 700, letterSpacing: "-0.02em" }}>{receipt.service}</div>
                <div style={{ display: "flex", fontSize: "19px", color: MUTED, marginTop: "8px" }}>
                  {`median-of-${receipt.evidence.measurement.sampleCount ?? 5} interface-health probes`}
                  {receipt.latencyMs != null ? ` · ${Math.round(receipt.latencyMs)}ms` : ""}
                </div>
              </div>
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                marginTop: "44px",
                border: `1px solid ${BORDER}`,
                borderRadius: "12px",
                padding: "18px 24px",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <div style={{ display: "flex", fontSize: "16px", color: MUTED, textTransform: "uppercase", letterSpacing: "0.14em" }}>evidence sha256</div>
                <div style={{ display: "flex", fontSize: "18px", color: TEXT, fontFamily: "monospace" }}>{`${receipt.contentHash.slice(2, 18)}…`}</div>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: "10px" }}>
                <div style={{ display: "flex", fontSize: "16px", color: MUTED, textTransform: "uppercase", letterSpacing: "0.14em" }}>anchored</div>
                <div style={{ display: "flex", fontSize: "18px", color: TEXT }}>BNB Chain · verified registry</div>
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "auto" }}>
              <div style={{ display: "flex", fontSize: "16px", color: FAINT }}>
                Interface-health evidence — replicable, not an endorsement of paid output
              </div>
              <div style={{ display: "flex", fontSize: "17px", color: ACCENT }}>databard.persidian.com</div>
            </div>
          </div>
        ),
        { width: 1200, height: 630 },
      );
    }
  }

  const receipts = await getAgentIdReceipts();
  const rows = receipts.slice(0, 3);
  const top = rows.reduce<number>((best, r) => Math.max(best, r.score), 0);

  return new ImageResponse(
    (
      <div style={{ ...SHELL }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: "18px", letterSpacing: "0.28em", textTransform: "uppercase", color: ACCENT }}>
              DataBard Probe Receipts
            </div>
            <div style={{ display: "flex", fontSize: "42px", fontWeight: 700, marginTop: "14px", letterSpacing: "-0.03em", lineHeight: 1.1, maxWidth: "760px" }}>
              Which agent services answer before money moves?
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
            <div style={{ display: "flex", fontSize: "64px", fontWeight: 700, color: SUCCESS, lineHeight: 1 }}>{top || "—"}</div>
            <div style={{ display: "flex", fontSize: "13px", color: MUTED, letterSpacing: "0.16em", textTransform: "uppercase", marginTop: "6px" }}>
              top score / 100
            </div>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            marginTop: "30px",
            border: `1px solid ${BORDER}`,
            borderRadius: "12px",
            padding: "8px 24px",
          }}
        >
          {rows.map((r, i) => (
            <div
              key={r.slug}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "13px 0",
                borderTop: i === 0 ? "none" : `1px dashed ${BORDER}`,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
                <div style={{ display: "flex", fontSize: "17px", color: MUTED, width: "30px" }}>{`0${i + 1}`}</div>
                <div style={{ display: "flex", fontSize: "24px", fontWeight: 600 }}>{r.service}</div>
                <div style={{ display: "flex", fontSize: "16px", color: MUTED }}>
                  {r.latencyMs != null ? `${Math.round(r.latencyMs)}ms` : ""}
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
                <div style={{ display: "flex", fontSize: "15px", color: FAINT, fontFamily: "monospace" }}>
                  {`sha256:${r.contentHash.slice(2, 10)}…`}
                </div>
                <div style={{ display: "flex", fontSize: "30px", fontWeight: 700, color: scoreColor(r.score), width: "64px", justifyContent: "flex-end" }}>
                  {r.score}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "auto" }}>
          <div style={{ display: "flex", fontSize: "16px", color: MUTED }}>
            Median-of-5 interface-health probes · sha256 evidence · anchored on BNB Chain
          </div>
          <div style={{ display: "flex", fontSize: "17px", color: ACCENT }}>databard.persidian.com</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
