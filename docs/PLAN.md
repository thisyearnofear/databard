# DataBard — Development Plan

*Rewritten 18 September 2026. Phases 1–9 are compressed history; the forward
roadmap reflects the two-front-door strategy (see [`STRATEGY.md`](STRATEGY.md)).*

## What We're Building

DataBard turns public data into public accounting: reports people share and
agents call — every finding dated, receipted, and checkable. Human front door:
public reports and commissioned editions. Machine front door: A2MCP tools with
x402 payment. One deterministic engine underneath; the wizard and its audio
briefings remain as a supporting surface.

## Where We Are (October 2026)

- **Live:** report-first landing with interactive examples; `/earn` directory +
  free previews; commissioned editions ($25 PUSD/SOL/USDC, pinned snapshot,
  receipt, attribution, subject @-mentions); `/superteam` showcase; `/league`;
  `/roast`; `/verify`.
- **Live (agents):** A2MCP tools — free `health-check`, $1 `briefing` (x402 on
  X Layer), $0.25 `probe` (service-quality oracle, repriced for the relist),
  `writeback`, `tools` discovery. ChatGPT plugin: free `health_check` via
  Streamable HTTP at `/mcp` (Oct 7; usage-only scoreboard). Published probe
  verdicts at `/probe/verdicts` (cron-gated). OKX.AI relist resubmitted Nov 27
  (round 4 — structured service-info fix, `approvalStatus: 3` under final
  review); Monid adapter shipped. Real calls happening; volume unproven.
- **Kept, supporting:** the wizard (trimmed Oct 2 after prod data confirmed
  near-zero usage of dead actions; connect dbt, catalogs, Dune, subgraphs,
  DataHub, Monid → synthesis + optional audio briefing), Pro digests, alerts.
- **Live (Oct 22):** Beam × HF contest entry shipped — `/benchmarks/beam`
  (Beam 1.0 501B graded on the production synthesis workload: 65% checks at
  7.7s vs prod llama-3.3-70b 98% at 52s), `/labs/beam-audit` interactive demo
  (DDL → parse → score → narrated analysis, reasoning stream visible, free
  Reflection allowance + quota guard), dataset
  `Papajams/agent-service-quality` on HF, static HF Space doorway
  (`Papajams/beam-data-audit`). Entry comment due on the Beam model repo page
  by Mon Nov 2 — see `docs/BEAM.md`.
- **Infra (Oct 2):** paid-briefing latency monitor (daily) + probe-payer float
  docs in OPERATIONS; `/admin/funnel` dashboard with remediation plan; payment
  verification polling instead of recovery dead-ends.
- **Honest gaps:** no proven edition sales yet; league live-scan cron still
  open; user interviews still owed (Phase 7 debt, carried into Phase 11).

## Active timeboxed validation (Nov 27 – Dec 9)

The Binance Agent ID hackathon is a **validation candidate, not an entered
commitment**. It is a distribution experiment for Probe receipts, not a roadmap
change: enter only if the 48-hour contract-interaction, evidence-model, x402,
and external-distribution gates in
[`BINANCE_AGENT_ID_HACKATHON.md`](BINANCE_AGENT_ID_HACKATHON.md) pass by Nov 29.
If they do not, skip the submission and at most publish the hackathon
service-quality index as a Probe marketing artifact. Phase 11 user interviews
and manual outreach remain the plan of record unless those gates prove a
time-limited exception is worth taking.

Validation progress on Nov 27: the Option B receipt/request contract is
implemented and locally proven (including a real BSC fork simulation against
the official Agent ID registry); the first Reckon/MintBeacon/Pokter receipt
evidence artifacts exist under `public/probe/receipts/`; BNB x402 is cut from
v1 unless Binance Web3 API credentials arrive; deployment, verification, and
external-wallet traction remain unresolved. First-market scan:
[`AGENT_ID_HACKATHON_INVENTORY.md`](AGENT_ID_HACKATHON_INVENTORY.md).

Validation outcome on Dec 8: the contract, production request loop, and
compliant injected-wallet path shipped, but the read-only scan at 12:49 UTC
still showed 0/30 distinct external Agent ID requesters after targeted GitHub,
X, and Colony outreach. That fails the internal continuation gate. Do not do
further hackathon-specific engineering or manufactured interaction chasing;
any official submission is owner-only, cheap visibility and must state the
adoption state honestly. Return to Phase 11 edition-loop proof after the
deadline.

Second timeboxed candidate (opened Dec 15): **Build Break** (buildbreak.sh),
Convex's five-week partner-stack event running Dec 14 → Jan 15 with $18k+
in prizes and weekly re-entry allowed. Fit is medium as a distribution bet,
medium-low as a product bet — Convex is effectively mandatory and our store
is file-based, so only a scoped, mission-aligned surface qualifies: the
leading candidate is a Convex-backed public registry of verifiable findings
(Phase 10), not a store migration. Gates and kill criteria live in
[`BUILD_BREAK.md`](BUILD_BREAK.md): decide by the Week 1 close (Dec 20),
first realistic submission window is Week 2–3, and all hackathon work stops
by Jan 3 if the Convex read-path isn't serving production. Phase 11 remains
the plan of record; Build Break may not displace its interviews or outreach.

## History (compressed)

| Phase | Era | Outcome |
|---|---|---|
| 1–2 | Hackathon core | Wizard, two-voice scripts, TTS, episode player, Stripe Pro |
| 3–4 | Analysis-first | Dashboard-first flow, trend narratives, format picker |
| 5 | Viral hooks | Share cards, Monday email, `/roast`, badges, event tracking |
| 6–6.8 | Solana demo + workspaces | `/verify`, Teams/Protocols split, Grove persistence, A2MCP tools, OKX ASP registered, `/league`, stay-alive cron |
| 7.1 | Portable evidence | Chain-neutral receipt, offline verification, Solana adapter (World's Fair slice) |
| 8 | Field-sales discovery | Parked vertical experiment ([`FIELD_SALES_ALLOCATION.md`](FIELD_SALES_ALLOCATION.md)) |
| 9 | Future list | Candidate tracker (parked), Azure, Purview |
| 9.5 | Public accounting pivot | `/superteam` showcase → parameterised `/earn` editions; PUSD + SOL/USDC checkout; anti-agency rule; OKX listing **approved**; Probe shipped; Monid "We Kill" submission; report-first landing replaces wizard-first |

## Forward Roadmap

### Phase 10: Public Record Identity — in progress

Make the product look like what it is: a registry of verifiable findings.

- [ ] Registry/visual identity pass across landing, report pages, publishing flow
- [ ] Report pages recast as dated filings; receipt presented as the seal
- [ ] Publish "seal lands" moment (real states only, no simulated progress)
- Gate: a cold visitor can say what DataBard is in one sentence after 10 seconds on `/`.

### Phase 11: Prove the Edition Loop

The edition is the business; prove the loop loops before building more of it.

- [ ] 5 user interviews (carried debt from Phase 7): sponsors + protocol data teams
- [ ] Manual outreach to the 10 most flattering Earn previews, one per day
- [ ] First 3 published editions from real customers (not us)
- [ ] Instrument preview → publish conversion and share rate; review weekly
- [ ] One hand-made 60s audio cut of the `/superteam` showcase as a share
      asset — the cheap test of whether the bard belongs on public reports
- Gate: evidence that a shared preview produces a new preview (loop), or a
  written post-mortem on why it doesn't.

### Phase 12: Datasets Beyond Earn (the unlock)

- [ ] Bring-your-own-dataset surface: Dune query, CSV, or API → accounting page
- [ ] Customer-defined entities + metrics whitelist; engine does the rest
- [ ] Receipt coverage for user-supplied sources, with provenance labels
- Gate: one external dataset produces a page its owner shares, with zero
  hand-curation from us (agency-creep tripwire).

### Phase 13: Sponsored Editions

- [ ] Named-sponsor slot on a flagship public artifact (league or ecosystem report)
- [ ] Media-model pricing; adjacency to a trusted artifact, never custom labour
- Gate: one paid sponsor, sold on the strength of Phase 11 distribution numbers.

### Phase 14: Agent-Economy Depth

- [ ] Public probe verdicts (the "Wirecutter for agent services" content engine)
- [ ] Free → paid conversion instrumentation on the A2MCP funnel
- [ ] Probe attestation volume on X Layer; OKX/Monid listing optimisation
- [ ] Monday live-scan cron for `/league` (carried from Phase 7)
- [ ] Bulk service checks as a tool (index already computes them) + `suggest_services` ("which endpoints should I probe?")
- [ ] Stripe/MPP rails next to x402 so humans can buy briefings without X Layer wallets
- [ ] Status endpoint per paid call; advertise portable evidence receipts (anti-lock-in)
- Gate: sustained weekly paid calls from agents we don't know personally.

### Parked (not the roadmap)

- Field-sales allocation vertical — [`FIELD_SALES_ALLOCATION.md`](FIELD_SALES_ALLOCATION.md)
- Candidate website tracker — [`CANDIDATE_TRACKER.md`](CANDIDATE_TRACKER.md)
- Azure migration — [`AZURE.md`](AZURE.md)
- Purview Tier-1 adapter — [`PURVIEW_ADAPTER.md`](PURVIEW_ADAPTER.md)
- Custom voice personalities, benchmarking, custom Anchor program

## Paper Canvas (developer tool)

The Paper.design MCP integration in `src/lib/paper-canvas.ts` renders dashboard
slides onto a live Paper canvas for design iteration. Requires Paper Desktop
locally; not used in the user-facing export path. The pure HTML builders remain
the single source of truth for preview and PDF export.
