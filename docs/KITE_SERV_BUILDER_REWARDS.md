# Kite × SERV Builder Rewards — evaluation and readiness

> **Status: entered for December 2026 (prepared 2026-12-22).**
> Source: https://gokite.community/online/kite-serv-builder-rewards-2026-12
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
  (OpenServ graphs ignore ordinary user messages). Fail-open: any config,
  network, API, or parse failure yields `null` and the deterministic verdict
  stands unchanged. Unit tests: `tests/serv-graph.unit.ts`.
- **Electric Capital registration.** PR
  <https://github.com/electric-capital/open-dev-data/pull/3278> adds
  `repadd KiteAI https://github.com/thisyearnofear/databard`.
- **December merge.** PR
  <https://github.com/thisyearnofear/databard/pull/2> — SERV Graph review
  lane + tests + this doc, merged into `main`.

## Gaps / owner actions before the claim

1. **Create the named SERV Graph** in the OpenServ console for Probe verdict
   review and capture a screenshot (required in every biweekly X post). The
   client expects its `gr_...` id.
2. **Set production env** on the host: `SERV_GRAPH_ENABLED=1`,
   `SERV_GRAPH_ID`, `SERV_API_KEY` (keep the graph optional and advisory).
3. **Merge** the Electric Capital PR (#3278) — work counts only after merge.
4. **Merge** the December PR into `main`.
5. **Biweekly X posts**: stack + SERV Graph screenshot, tagging `@openservai`
   and `@GoKiteAI`.
6. **Claim form** before 2026-12-31 23:59 UTC (and at each month end through
   February 2027).
7. **Confirm eligibility detail** with OpenServ: the rules say "Kite Passport
   or x402 payments"; DataBard's x402 rail is OKX-facilitated on X Layer, not
   Kite Passport. Confirm a generic x402 endpoint qualifies (Elcaro is
   confirming the same question).

## Guardrails

- The SERV Graph is advisory only: deterministic Probe scores, ranking,
  payment flow, and on-chain attestation are unaffected.
- Graph failures never block or degrade the paid response (fail-open, bounded
  by `SERV_GRAPH_TIMEOUT_MS`, default 20s).
- No reward narrative leaks into product positioning; the paid endpoints and
  quality oracle stand on their own.
