import { ImageResponse } from "next/og";
import { NextRequest } from "next/server";
import { shares } from "@/lib/store";
import { scoreFromEpisode } from "@/lib/score-card";
import { scoreHex } from "@/lib/product/score-tone";
import type { Episode } from "@/lib/types";

export const runtime = "nodejs";

/**
 * Score card for shared briefings. Slack/X unfurl of /episode/:id.
 * Usage: /api/og?id=abc123&seg=3
 */
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  const segRaw = req.nextUrl.searchParams.get("seg");
  const episode = id ? shares.get<Episode>(id) : null;
  const seg = segRaw != null && segRaw !== "" ? Number.parseInt(segRaw, 10) : null;
  const card = episode ? scoreFromEpisode(episode, Number.isFinite(seg) ? seg : null) : null;

  if (!episode) {
    return new ImageResponse(
      (
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            background: "#100b1c",
            color: "#ece8f5",
            padding: "56px 64px",
            fontFamily: "system-ui, sans-serif",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", fontSize: "18px", letterSpacing: "0.28em", textTransform: "uppercase", color: "#8f6bff" }}>
              DataBard · Public evidence desk
            </div>
            <div style={{ display: "flex", fontSize: "15px", letterSpacing: "0.18em", textTransform: "uppercase", color: "#9d94b8" }}>
              Dated · receipted · checkable
            </div>
          </div>

          <div style={{ display: "flex", flex: 1, alignItems: "center", gap: "54px" }}>
            <div style={{ display: "flex", flexDirection: "column", width: "610px" }}>
              <div style={{ display: "flex", fontSize: "64px", fontWeight: 700, lineHeight: 1.02, letterSpacing: "-0.045em" }}>
                Public accounting you can check.
              </div>
              <div style={{ display: "flex", fontSize: "25px", lineHeight: 1.42, color: "#b8b0ca", marginTop: "28px" }}>
                Dated, receipted public reports for ecosystems — and evidence tools agents can call before money moves.
              </div>
              <div style={{ display: "flex", gap: "12px", marginTop: "34px" }}>
                {["Reports", "Agents", "Verify"].map((label) => (
                  <div key={label} style={{ display: "flex", border: "1px solid #4a3c70", borderRadius: "999px", padding: "10px 16px", fontSize: "17px", color: "#d8d2e8" }}>
                    {label}
                  </div>
                ))}
              </div>
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                width: "390px",
                minHeight: "360px",
                borderRadius: "24px",
                background: "#f3ecdc",
                color: "#241a32",
                padding: "34px 36px",
                boxShadow: "0 24px 70px rgba(0, 0, 0, 0.36)",
              }}
            >
              <div style={{ display: "flex", fontSize: "15px", letterSpacing: "0.2em", textTransform: "uppercase", color: "#7656d8" }}>
                Evidence artifact
              </div>
              <div style={{ display: "flex", fontSize: "35px", fontWeight: 700, lineHeight: 1.12, letterSpacing: "-0.03em", marginTop: "22px" }}>
                Public input → deterministic finding → receipt
              </div>
              <div style={{ display: "flex", flexDirection: "column", marginTop: "auto", gap: "12px", fontSize: "19px", color: "#5c526c" }}>
                <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid #d5c9b5", paddingTop: "14px" }}>
                  <div>Observed</div><div style={{ fontWeight: 700, color: "#241a32" }}>dated</div>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <div>Receipt</div><div style={{ fontWeight: 700, color: "#241a32" }}>hash-linked</div>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <div>Verification</div><div style={{ fontWeight: 700, color: "#241a32" }}>independent</div>
                </div>
              </div>
            </div>
          </div>

          <div style={{ display: "flex", fontSize: "17px", color: "#6f6588" }}>
            databard.persidian.com
          </div>
        </div>
      ),
      { width: 1200, height: 630 },
    );
  }

  const name = card?.name ?? "Your data";
  const score = card?.score;
  const quote = card?.quote ?? "Health scores, what changed, and a briefing you can forward.";
  const speaker = card?.speaker ?? "Morgan";
  const accent = score == null ? "#7c5bf5" : scoreHex(score);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background: "#0a0a0f",
          color: "#e4e4ef",
          padding: "56px 64px",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div
            style={{ display: "flex", flexDirection: "column",
              fontSize: "18px",
              letterSpacing: "0.28em",
              textTransform: "uppercase",
              color: "#7c5bf5",
            }}
          >
            DataBard
          </div>
          {card && card.failed > 0 && (
            <div style={{ display: "flex", flexDirection: "column", fontSize: "18px", color: "#f55b5b" }}>
              {card.failed} failing
            </div>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "flex-end", gap: "28px", marginTop: "48px" }}>
          <div
            style={{ display: "flex", flexDirection: "column",
              fontSize: "128px",
              fontWeight: 700,
              lineHeight: 0.85,
              letterSpacing: "-0.04em",
              color: accent,
            }}
          >
            {score == null ? "—" : String(score)}
          </div>
          <div style={{ display: "flex", flexDirection: "column", paddingBottom: "12px" }}>
            <div
              style={{ display: "flex", flexDirection: "column",
                fontSize: "22px",
                letterSpacing: "0.16em",
                textTransform: "uppercase",
                color: "#8888a0",
              }}
            >
              Health
            </div>
            <div
              style={{ display: "flex", flexDirection: "column",
                fontSize: "44px",
                fontWeight: 700,
                letterSpacing: "-0.03em",
                marginTop: "4px",
                maxWidth: "720px",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {name}
            </div>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            marginTop: "40px",
            maxWidth: "980px",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", fontSize: "28px", lineHeight: 1.35, color: "#b0b0c8" }}>
            {`"${quote}"`}
          </div>
          <div style={{ display: "flex", flexDirection: "column", fontSize: "18px", color: "#8888a0", marginTop: "12px" }}>
            {`— ${speaker}`}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            marginTop: "auto",
            fontSize: "18px",
            color: "#555570",
          }}
        >
          databard.persidian.com
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
