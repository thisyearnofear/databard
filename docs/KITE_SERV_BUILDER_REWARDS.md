# Kite × SERV Builder Rewards — evaluation and readiness

> **Status: entered; December 2026 claim submitted 2026-12-22** — awaiting
> Kite/OpenServ review (days 1–5 of January 2027) and the Electric Capital
> registration merge. Source: https://gokite.community/online/kite-serv-builder-rewards-2026-12
> This is an event/opportunity note, not a product roadmap change. The SERV
> Graph lane is advisory and feature-flagged; it never alters Probe scores,
> ranking, payment outcomes, or attestation.

## The program

Kite × SERV Builder Rewards runs **December 2026 through February 2027**:

| Reward | Requirement |
|---|---|
| **5 USDC / month** | Merge ≥1 meaningful feature, fix or test into `main` from your own GitHub account; post progress on X every 2 weeks |
| **15 USDC streak bonus** | Earn the monthly reward in all three months |
| **100 USDC Best Improvement** | Monthly winner picked by Kite and OpenServ (runner-up 50 USDC) |

Published requirements:

1. Build with a **SERV Graph** and **Kite** (Kite Passport or x402 payments) in a
   **public repository with a licence**.
2. Register the repository with Electric Capital's `open-dev-data` under the
   **KiteAI** ecosystem. Work counts only after the registration PR merges.
3. Each month, merge at least one meaningful feature, fix or test into `main`
   from a real personal GitHub account (no bot/README-only/whitespace/version
   bumps).
4. Post progress on X every two weeks: stack + **SERV Graph screenshot**,
   tagging `@openservai` and `@GoKiteAI`.
5. Submit OpenServ's monthly claim form by 23:59 UTC on the last day of the month.

## DataBard's fit

- **x402 is shipped infrastructure.** `src/lib/x402.ts` runs an OKX-facilitated
  x402 server (exact EIP-3009 USDT0 on X Layer, `eip155:196`) gating the paid
  A2MCP endpoints: `/api/agent/probe` ($0.25/call) and `/api/mcp/briefing`
  ($1.00/call). Settlement is synchronous and verified.
- **Repo shape fits.** `thisyearnofear/databard` is public, Apache-2.0
  licensed, default branch `main`.
- **SERV Graph lane added (2026-12-22).** `src/lib/serv-graph.ts` is a
  feature-flagged OpenServ Responses-API client (`SERV_GRAPH_ENABLED=1`,
  `SERV_GRAPH_ID=gr_...`, `SERV_API_KEY`, `SERV_BASE_URL`, optional
  `SERV_GRAPH_TIMEOUT_MS`). When enabled, the paid Probe endpoint asks the
  graph to review the ranked verdict and attaches an advisory `graphReview`
  (`{graphId, review, latencyMs}`). Graph input is sent in `instructions`
  (OpenServ graphs ignore ordinary user messages). The graph's input schema is
  strict, so `instructions` is the pure JSON object `{question, ranked,
  keyFindings, nextStep}`; JSON output `{"review": ...}` is unwrapped. Fail-open:
  any config, network, API, or parse failure yields `null` and the deterministic
  verdict stands unchanged. Unit tests: `tests/serv-graph.unit.ts`.
- **Named graph created (2026-12-22):** **DataBard Probe Verdict Reviewer**
  (`gr_50022ecdd5fdfbe0`) in the OpenServ console — 1 agent, 1 decision,
  5 scripts; strict input schema; output schema `{review: string}`; `maxSteps`
  lowered from the default 50 to 12 to keep the per-run cost estimate under the
  workspace credit balance. Canvas screenshot:
  [`docs/evidence/serv-graph-databard.png`](evidence/serv-graph-databard.png).
- **Electric Capital registration.** PR
  <https://github.com/electric-capital/open-dev-data/pull/3278> adds
  `repadd KiteAI https://github.com/thisyearnofear/databard`.
- **December merge.** PR
  <https://github.com/thisyearnofear/databard/pull/2> — SERV Graph review
  lane + tests + this doc, merged into `main` on 2026-12-22.

## Readiness checklist

1. ~~**Create the named SERV Graph**~~ — done 2026-12-22: **DataBard Probe
   Verdict Reviewer** (`gr_50022ecdd5fdfbe0`); screenshot saved.
2. ~~**Set production env**~~ — done 2026-12-22 on `snel-bot`
   (`/opt/databard/.env`): `SERV_GRAPH_ENABLED=1`, `SERV_GRAPH_ID`,
   `SERV_API_KEY`, `SERV_BASE_URL`; backup at `.env.bak-20261222`. Deployed
   2026-12-22 (release `20261222_135835`, commit `471c371`).
3. **Merge** the Electric Capital PR (#3278) — still open, awaiting
   maintainers; work counts only after merge.
4. ~~**Merge** the December PR into `main`~~ — merged 2026-12-22.
5. ~~**Biweekly X posts**~~ — December thread posted 2026-12-22 as
   `@persidiandotcom` (links below); stack + SERV Graph screenshot, tagging
   `@openservai` and `@GoKiteAI`.
6. ~~**Claim form**~~ — December claim submitted 2026-12-22 (details below).
7. **Confirm eligibility detail** with OpenServ — still open: the rules say
   "Kite Passport or x402 payments"; DataBard's x402 rail is OKX-facilitated
   on X Layer, not Kite Passport. Submitted under "x402 payments"; confirm a
   generic x402 endpoint qualifies (Elcaro has the same question open).

## Next cadence (January–February 2027)

- One meaningful merge into `main` each month.
- A progress post on X every 2 weeks: stack + SERV Graph screenshot, tagging
  `@openservai` and `@GoKiteAI` (DataBard account: `@persidiandotcom`).
- Submit the monthly claim form by 23:59 UTC on the last day of each month.
- Watch for the Electric Capital PR (#3278) merge; December work counts only
  after it lands.

## Guardrails

- The SERV Graph is advisory only: deterministic Probe scores, ranking,
  payment flow, and on-chain attestation are unaffected.
- Graph failures never block or degrade the paid response (fail-open, bounded
  by `SERV_GRAPH_TIMEOUT_MS`, default 20s).
- No reward narrative leaks into product positioning; the paid endpoints and
  quality oracle stand on their own.


## X post drafts

> Cadence: every 2 weeks. Tag `@openservai` and `@GoKiteAI`; attach the SERV
> Graph screenshot. DataBard's posting account: **@persidiandotcom**.

### December 2026 — **posted 2026-12-22** as @persidiandotcom

Main post: <https://x.com/persidiandotcom/status/2135412752654987414>

```text
Before your agent pays another agent, it asks Probe: is this service worth it?

DataBard × @openservai × @GoKiteAI — December update for Kite × SERV Builder Rewards.

x402-paid on X Layer · a new SERV Graph reviews every Probe verdict.
```

Attachment: `docs/evidence/x-post-databard-1.png` (designed card with the
SERV Graph console screenshot; source `docs/evidence/serv-graph-databard.png`).

Thread reply (posted): <https://x.com/persidiandotcom/status/2135413255648784679>

```text
Inside the graph: 5 scripts + 1 decision + 1 agent step — deterministic code where it can be, judgment where it must be.

Scores never move; the graph only adds the analyst note. ↓
```

Attachments: `docs/evidence/x-post-databard-2.png` (graph flow diagram),
`docs/evidence/x-post-databard-3.png` (live run receipt).

### Next cadence posts (through Feb 2027)

Each post: stack line + what shipped since the last post + the SERV Graph
screenshot, tagging `@openservai` and `@GoKiteAI`.


## December claim — **submitted 2026-12-22**

- Form: Kite x SERV Builder Rewards: Monthly Participation (OpenServ Typeform)
- Month: December 2026 · Project: DataBard · GitHub: thisyearnofear
- Repo: <https://github.com/thisyearnofear/databard>
- Kite usage: x402 payments (Probe $0.25 / Briefing $1.00 on X Layer)
- Electric Capital PR: <https://github.com/electric-capital/open-dev-data/pull/3278>
  (answered "Not yet, it's still open" — pending maintainer merge)
- Commits: PR #2 merge `6fdd78d`, SERV Graph lane `4616cd6`/`c0b80e6`, strict-schema
  fix `471c371`
- X posts: <https://x.com/persidiandotcom/status/2135412752654987414> +
  <https://x.com/persidiandotcom/status/2135413255648784679>
- Best Improvement: Yes
- Payout wallet: `0x1e17B4FB12B29045b29475f74E536Db97Ddc5D40`
- Confirmation: "Thanks for submitting!" — review days 1–5 of January 2027,
  payout/winners by the 10th.


## December 2026 — v2 narrative film + second thread (posted)

Narrative two-host film (74s, ElevenLabs `eleven_v4` Alex + Morgan, bespoke Music v2
score): `videos/kite-rewards-dec-v2/databard-kite-rewards-dec-v2.mp4` (script
`SCRIPT.md`, review `REVIEW.md`).

Main post (video attached): <https://x.com/persidiandotcom/status/2135486213322863096>

```text
Your AI agent is about to pay for data. Is the service any good?

One scored 88/100. Another scored 41/100. DataBard checks before your agent pays — and explains why in plain language.

DataBard × @openservai × @GoKiteAI — December update for Kite × SERV Builder Rewards
```

Reply (stack + SERV Graph screenshot, `docs/evidence/x-post-databard-1.png`):
<https://x.com/persidiandotcom/status/2135486692266312142>

Cross-post from @UNgethe: <https://x.com/UNgethe/status/2135488302472163459>
Engagement replies from @UNgethe:
<https://x.com/UNgethe/status/2135477180125548675> (@Kite_Frens_Eco),
<https://x.com/UNgethe/status/2135477203592999209> (@openservai),
<https://x.com/UNgethe/status/2135477323545866409> (@GoKiteAI).
