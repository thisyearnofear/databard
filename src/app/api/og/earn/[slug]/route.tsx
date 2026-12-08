import { ImageResponse } from "next/og";
import { loadEarnEdition, loadEarnListings, sponsorFocus } from "@/lib/superteam-earn";
import { sponsorForSlug } from "@/lib/editions";

export const runtime = "nodejs";
export const revalidate = 3600;

function fmtUsd(n: number): string {
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${Math.round(n)}`;
}

const FOCUS_COLOR = "#8f6bff";
const OTHER_COLORS = ["#358ff3", "#28d26e", "#f59e0b", "#f05abe"];

/** Flatten a race series into an SVG polyline path inside the plot box. */
function racePath(rows: Record<string, string | number>[], key: string, w: number, h: number, max: number): string {
  const n = rows.length;
  return rows
    .map((r, i) => {
      const x = (i / (n - 1)) * w;
      const y = h - ((Number(r[key]) || 0) / max) * h;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

interface RouteProps {
  params: Promise<{ slug: string }>;
}

/**
 * OG card for commissioned + preview Earn sponsor editions (/earn/[slug]).
 * Published editions render their pinned numbers; previews render live.
 */
export async function GET(_req: Request, { params }: RouteProps) {
  const { slug } = await params;
  try {
    const { listings } = await loadEarnListings();
    const resolved = await sponsorForSlug(slug, listings);
    if (!resolved) throw new Error("unknown sponsor");

    const edition =
      resolved.published?.edition ??
      (await loadEarnEdition(new Date(), sponsorFocus(resolved.name, `/earn/${slug}`)));

    const focus = edition.focus;
    const race = edition.race;
    const raceMax = Math.max(1, ...race.keys.map((k) => Number(race.rows.at(-1)?.[k]) || 0));
    const strongest = [
      { rank: focus.rankByListings, pool: edition.totals.sponsors, label: "by listings" },
      { rank: focus.rankByRewards, pool: edition.totals.sponsors, label: "by reward volume" },
      { rank: focus.rankBySubmissions, pool: edition.totals.sponsors, label: "by builder submissions" },
      ...(focus.isChapter && focus.rankByRewardsChapters > 0
        ? [{ rank: focus.rankByRewardsChapters, pool: edition.chapters.length, label: "among chapters" }]
        : []),
    ].filter((candidate) => candidate.rank > 0)
      .sort((a, b) => a.rank - b.rank || b.pool - a.pool)[0] ??
      { rank: focus.rankByListings, pool: edition.totals.sponsors, label: "by listings" };
    const observedAt = new Date(edition.observedAt);
    const observedLabel = Number.isNaN(observedAt.getTime())
      ? "PUBLIC DATA"
      : `OBSERVED ${observedAt.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }).toUpperCase()}`;
    const PW = 1072, PH = 200;
    const colorOf = (k: string) =>
      k === focus.name ? FOCUS_COLOR : OTHER_COLORS[race.keys.indexOf(k) % OTHER_COLORS.length];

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
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ fontSize: "18px", letterSpacing: "0.28em", textTransform: "uppercase", color: "#7c5bf5" }}>
                DataBard · Public accounting
              </div>
              <div style={{ fontSize: "20px", color: "#8888a0", marginTop: "8px" }}>
                {`${edition.totals.listings.toLocaleString("en-US")} listings · ${edition.totals.submissions.toLocaleString("en-US")} submissions · ${observedLabel}`}
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
              <div style={{ fontSize: "40px", fontWeight: 700 }}>{`#${strongest.rank}`}</div>
              <div style={{ fontSize: "14px", color: "#8888a0", letterSpacing: "0.16em", textTransform: "uppercase" }}>
                {`${focus.short} ${strongest.label}`}
              </div>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", marginTop: "36px" }}>
            <div style={{ fontSize: "17px", color: "#7c5bf5", letterSpacing: "0.18em", textTransform: "uppercase" }}>
              {`${focus.name} · evidence receipt`}
            </div>
            <div style={{ fontSize: "47px", fontWeight: 700, marginTop: "8px", letterSpacing: "-0.03em", maxWidth: "1010px" }}>
              {edition.headline.card}
            </div>
            <div style={{ fontSize: "22px", color: "#b0b0c8", marginTop: "12px", maxWidth: "980px" }}>
              {`${focus.listings} listings · ${fmtUsd(focus.usdRewards)} in USD rewards · ${focus.submissions.toLocaleString("en-US")} builder submissions`}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", marginTop: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
              <div style={{ fontSize: "14px", color: "#8888a0", letterSpacing: "0.18em", textTransform: "uppercase" }}>
                The chapter race · cumulative listings by closing month
              </div>
              <div style={{ display: "flex", gap: "16px" }}>
                {race.keys.map((k) => (
                  <div key={k} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <div style={{ width: "10px", height: "10px", borderRadius: "2px", background: colorOf(k) }} />
                    <div style={{ fontSize: "13px", color: "#b0b0c8" }}>{k.replace("Superteam ", "") || k}</div>
                  </div>
                ))}
              </div>
            </div>
            <svg width={PW} height={PH} viewBox={`0 0 ${PW} ${PH}`}>
              {[0.25, 0.5, 0.75].map((f) => (
                <line key={f} x1={0} x2={PW} y1={PH * f} y2={PH * f} stroke="#2a2a3a" strokeWidth={1} strokeDasharray="3 6" />
              ))}
              {race.keys.map((k) => (
                <polyline
                  key={k}
                  points={racePath(race.rows, k, PW, PH, raceMax)}
                  fill="none"
                  stroke={colorOf(k)}
                  strokeWidth={k === focus.name ? 4 : 2.5}
                  strokeOpacity={k === focus.name ? 1 : 0.75}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ))}
            </svg>
          </div>
        </div>
      ),
      { width: 1200, height: 630 },
    );
  } catch {
    return new ImageResponse(
      (
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "#0a0a0f",
            color: "#e4e4ef",
            fontFamily: "system-ui, sans-serif",
            fontSize: "32px",
          }}
        >
          The Superteam Earn economy, measured — DataBard
        </div>
      ),
      { width: 1200, height: 630 },
    );
  }
}
