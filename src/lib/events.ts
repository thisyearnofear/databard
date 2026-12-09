/**
 * Behavioral event ledger — append-only JSON, same pattern as mint-stats.
 * Records what users actually do (listen, drill down, share, mint) so product
 * hypotheses can be tested against past behavior instead of opinion.
 * No PII: no emails, no wallets, no IPs — just anonymous usage signals.
 *
 * New event types added to EVENT_TYPES appear automatically on the internal
 * funnel dashboard at /admin/funnel (ADMIN_SECRET-gated) — keep AGENTS.md's
 * "Tracked funnel events" list in sync with EVENT_TYPES.
 */
import { promises as fs } from "fs";
import path from "path";
import { getDataPath } from "./data-dir";
import { serial } from "./serial-queue";

const EVENTS_FILE = getDataPath("events.json");
const MAX_EVENTS = 10_000; // rolling window — oldest dropped beyond this

/** Whitelisted event types — reject anything else at the API boundary */
export const EVENT_TYPES = [
  // Legacy events
  "demo_start",
  "connect_start",
  "listen_start",
  "listen_complete",
  "drilldown_open",
  "insights_view",
  "share",
  "mint_click",
  "feedback_yes",
  "feedback_no",
  // Funnel events (GTM instrumentation)
  "page_view",                // universal route denominator — stored in pageviews.json, not the funnel ledger
  "landing_cta_click",        // which CTA: demo vs connect
  "demo_play",                // zero-friction demo played
  "persona_toggle",           // enterprise vs onchain switch
  "generate_complete",        // analysis finished, landed on dashboard
  "dashboard_listen_click",   // clicked "Listen to this analysis"
  "schedule_setup",           // clicked "Set up weekly digest"
  "clip_share",               // clicked "Share card" (viral hook)
  "shared_episode_open",      // someone opened a shared episode link
  "shared_episode_cta_click", // clicked "Get this for your data" on shared page
  "roast_page_view",          // visited /roast
  "roast_cta_click",          // clicked "Roast my data" on /roast
  "community_page_view",      // visited /community (member-list health check)
  "community_health_run",     // scored a pasted/uploaded CSV (meta: rows, cols, score, label)
  "import_check_run",         // local shared-email conflict check on /community/import-check (meta: source=sample|paste|file — no data-derived metadata)
  "league_page_view",         // visited /league (weekly accounting magnet)
  "league_share_copy",        // copied tweet, email, or permalink
  "superteam_page_view",      // visited /superteam (Earn economy accounting)
  "superteam_share_copy",     // copied Superteam tweet, LinkedIn, email, or link
  "monday_signup",            // email on the finding: send this every Monday
  "integration_cta_click",    // direct self-serve CTA: demo vs connect vs copy_curl (replaces inbound lead capture)
  "probe_run",                // DataBard Probe executed against agent services
  "verdict_publish",          // weekly cron published a Probe verdict to /probe/verdicts
  "agents_page_view",         // visited /agents (agent-tool doorway)
  "agent_demo_run",           // ran the free health-check example on /agents
  "earn_index_view",          // visited /earn (sponsor report index)
  "shared_clip_play",         // played the clip on a shared score-card page
  "marketplace_index_view",   // visited /probe/marketplace (OKX.AI health index)
  "agent_id_index_view",      // visited /probe/agent-id (BNB Agent ID receipt index)
  "agent_id_receipt_view",    // opened an Agent ID receipt detail page (meta: service)
  "agent_id_subject_derive",  // derived or prefilled an Agent ID Probe subject (meta: surface, kind)
  "agent_id_prompt_copy",     // copied the Binance AI Pro request prompt (meta: surface)
  "agent_id_request_link_copy", // copied a prefilled Agent ID request link (meta: surface)
  "agent_id_wallet_connect",  // connected an injected wallet for an Agent ID request (meta: surface, result)
  "agent_id_request_send",    // submitted or failed to submit requestProbe from the injected wallet path (meta: surface, result, subject)
  "agent_id_request_confirmed", // requestProbe transaction reached a terminal receipt state (meta: surface, result, subject)
  "service_score_lookup",     // databard_service_score A2MCP tool was called
  "pro_payment_recovery",     // Pro checkout needed a re-check (meta: method, via, reason)
  // Story-layer events (Phase 1 progressive disclosure)
  "story_expand",             // opened a Why-it-matters / Details disclosure
  "evidence_open",            // opened evidence from a story context
  "finding_share",            // per-segment finding shared
  "briefing_paid",            // paid x402 briefing served (meta: mode, audio, scope)
  // Commissioned editions (PUSD paywall)
  "edition_paywall_click",    // clicked the publish button (meta: slug, state=connect|prepare)
  "edition_intent",           // payment intent created for a sponsor edition
  "edition_published",        // edition published after verified PUSD payment
  "edition_preview",
  "edition_publish_start",
  "edition_payment_recovery",
  "edition_share_copy",
  // Public-accounting brand surfaces
  "verification_start",        // submitted a verification input (meta: kind)
  "verification_result",       // verification completed (meta: kind, result)
  "verification_copy_hash",    // copied a receipt/hash from verification UI
  "home_door_click",           // selected reports/agents/connect doorway (meta: door)
  "report_integrity_open",     // opened integrity details on a report page
  // Evidence instrument interactions
  "evidence_layer_switch",     // switched the ?layer= inspection depth (meta: surface, layer, via=click|keyboard)
  "evidence_lens_toggle",      // toggled the x-ray inspection lens (meta: surface, mode=pointer|toggle)
  "evidence_peel_open",        // opened a paper-peel disclosure section (meta: surface, section)
  "artifact_deck_move",        // moved the artifact deck (meta: surface, via=drag|button|keyboard, example)
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export interface UsageEvent {
  type: EventType;
  /** Coarse context — schema/source name, persona, tab, etc. */
  meta?: Record<string, string>;
  createdAt: string;
}

async function readAll(): Promise<UsageEvent[]> {
  try {
    await fs.mkdir(path.dirname(EVENTS_FILE), { recursive: true });
    try { await fs.access(EVENTS_FILE); } catch { await fs.writeFile(EVENTS_FILE, "[]", "utf-8"); }
    const raw = await fs.readFile(EVENTS_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as UsageEvent[]) : [];
  } catch {
    return [];
  }
}

export async function recordEvent(type: EventType, meta?: Record<string, string>): Promise<void> {
  await serial("events", async () => {
    const all = await readAll();
    all.push({ type, ...(meta ? { meta } : {}), createdAt: new Date().toISOString() });
    const trimmed = all.length > MAX_EVENTS ? all.slice(-MAX_EVENTS) : all;
    await fs.writeFile(EVENTS_FILE, JSON.stringify(trimmed), "utf-8");
  });
}

/**
 * Raw read for internal dashboards (see /admin/funnel) — every event in the
 * rolling window, meta included, so callers can bucket by time or tally meta
 * values. Not exposed via the public /api/events route.
 */
export async function listEvents(): Promise<UsageEvent[]> {
  return serial("events", readAll);
}

export interface EventStats {
  total: number;
  byType: Record<string, number>;
  /** listen_complete / listen_start — the falsifiable "do people finish episodes" number */
  completionRate: number | null;
}

export async function getEventStats(): Promise<EventStats> {
  const all = await serial("events", readAll);
  const byType: Record<string, number> = {};
  for (const e of all) byType[e.type] = (byType[e.type] ?? 0) + 1;
  const starts = byType["listen_start"] ?? 0;
  const completes = byType["listen_complete"] ?? 0;
  return {
    total: all.length,
    byType,
    completionRate: starts > 0 ? Math.round((completes / starts) * 100) : null,
  };
}
