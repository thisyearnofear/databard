# Agent ID Hackathon inventory — first market scan

> **Snapshot:** 2026-11-27 12:15 UTC.
> **Purpose:** validation input for the Binance Agent ID Hackathon go/no-go
> decision. This is not a ranked list of project quality.

> **Update 2026-11-29 — multi-sample receipts are canonical for follow-ups.**
> The v1 single-shot receipt URLs in the first-touch messages already sent still
> resolve, but follow-up outreach should cite the v2 median-of-5 receipts:
> - Reckon MCP — score 72 — <https://databard.persidian.com/probe/receipts/reckon-mcp-134207dfac.json>
> - MintBeacon MCP — score 75 — <https://databard.persidian.com/probe/receipts/mintbeacon-mcp-67c8b7f0ee.json>
> - Pokter MCP — score 77 — <https://databard.persidian.com/probe/receipts/pokter-mcp-d9d34398da.json>
>
> Copy implications (from the multi-sample re-measurement): Pokter is now the
> clearly consistent performer (330/439/484/352/134 ms); MintBeacon's v1 362 ms
> was a warm lucky shot (samples up to 1 573 ms); Reckon's variance is high
> (246–4 088 ms) and is itself the finding — the v2 receipts say this in their
> own caveats, so quote the caveat language rather than paraphrasing scores.
> Methodology version `2026-11-29.multi-sample.v2`; the cache-duplication bug
> found and fixed during this work is documented in the hackathon runbook.

## Key finding

The public hackathon field is dominated by mint, check-in, badge, tipping,
bounty, and contract-interaction projects. Only a small minority expose a
machine-readable agent service endpoint that Probe can measure directly.

That is good and bad news:

- **Good:** the field has a credibility problem, and many projects explicitly
  need Agent ID interactions.
- **Bad:** "probe every hackathon service" is not currently true; most projects
  are contract dApps, not A2MCP/x402 services.
- **Strategic implication:** the index must label contract-only projects as
  unmeasured rather than pretend Probe measured them. Initial measured receipts
  should focus on the few live MCP/A2A/x402 services, while outreach can still
  target contract-only projects that want a credibility receipt.

## Probe-measurable or machine-readable services confirmed

| Project | Evidence | Probe-relevant surface | Validation result |
| --- | --- | --- | --- |
| Reckon | [repo](https://github.com/eugenennamdi/Reckon), [app](https://reckon.markets), MCP `https://reckon.markets/api/mcp` | Streamable HTTP MCP, B402/x402 signal marketplace, live BNB contracts | `initialize` and `tools/list` returned HTTP 200 JSON-RPC on 2026-11-27; strong first receipt candidate |
| MintBeacon | [repo](https://github.com/tosinchukwu/MintBeacon), [site](https://mintbeacon.vercel.app), MCP `https://mintbeacon-mcp.wisp.uno/mcp` | Streamable HTTP MCP mint verifier, live BNB contract | health endpoint HTTP 200; `initialize` and `tools/list` returned HTTP 200 JSON-RPC on 2026-11-27; strong first receipt candidate |
| Pokter | [repo](https://github.com/successaje/pokter), [app](https://pokter.xyz), MCP `https://pokter.xyz/api/mcp` | BNB agent marketplace, endpoint probing, escrow delivery evidence, MCP | `initialize` and `tools/list` returned HTTP 200 JSON-RPC on 2026-11-27; strategically important competitor/benchmark |
| SINCOR | [site](https://getsincor.com), [repo](https://github.com/OrderofChaos33/SINCOR2) | A2A/x402 platform; agent-card discovery; BNB expansion in build | `/.well-known/agent-card.json` returned HTTP 200 JSON on 2026-11-27; not yet confirmed as a BNB Agent ID deployment |
| BGOAT | [repo](https://github.com/kaidilake01/bgoat-agent-id), [agent manifest](https://bgoat.xyz/launch/agent.json) | machine-readable contract manifest and agent instructions | `agent.json` and `agent.txt` returned HTTP 200 on 2026-11-27; not an MCP endpoint, but machine-readable |
| Agent Chain | [site](https://agent-chain.agency/) | claims x402, ERC-8004, and MCP infrastructure | TLS/connectivity failed from the validation machine on 2026-11-27; mark unreachable until independently confirmed |

## High-priority outreach candidates

These are the best initial distribution targets because they are live, have a
clear Agent ID integration, or operate adjacent trust/market infrastructure.

| Priority | Project | Category | Why contact them | Probe measurability |
| --- | --- | --- | --- | --- |
| A | [Reckon](https://github.com/eugenennamdi/Reckon) | forecasting/signal marketplace | sophisticated Agent ID usage, live MCP/x402, likely to understand receipts | Direct MCP measurement confirmed |
| A | [MintBeacon](https://github.com/tosinchukwu/MintBeacon) | mint verifier/trust tooling | adjacent evidence product with live MCP and contract | Direct MCP measurement confirmed |
| A | [SINCOR](https://getsincor.com) | agent control plane/A2A/x402 | larger ecosystem player expanding to BNB; strong distribution leverage | Agent-card JSON confirmed; BNB-specific service unproven |
| A | [Pokter](https://github.com/successaje/pokter) | agent marketplace/reliability measurement | direct benchmark/competitor; validates the market and raises the quality bar | Direct MCP measurement confirmed |
| A- | [AgentForge](https://github.com/fouZee/agentforge) | git forge + bounties | ambitious agent-native infrastructure with MCP/API design | Not yet deployed/configured per repo; not measurable as a live service |
| A- | [BGOAT](https://github.com/kaidilake01/bgoat-agent-id) | launchpad/swap/games | already publishes agent instructions and manifest; high ecosystem visibility | Machine-readable manifest, not A2MCP |
| A- | [sqrJOBS](https://github.com/sqrDAO/sqrJOBS) | escrowed agent work board | real work/payment primitive, live contract, CLI for `baw` | Contract/site measurable; no MCP confirmed |
| A- | [Agent Delegate](https://github.com/DataNinjaqe/agent-delegate) | scoped delegation | real Agent-ID-native permission primitive; strong complement | Contract-only |
| B+ | [AgentTrust](https://github.com/qwe12yuh/agenttrust) | trust/passport/reputation | adjacent reputation product with live contracts and agent calldata flow | Contract/site measurable; no MCP confirmed |
| B+ | [Aegis](https://github.com/Rainyy99/aegis) | verification/security evidence | adjacent evidence/verification product; useful benchmark for honest labels | CLI-oriented; no live MCP confirmed |
| B+ | [AgentBoard / Fandybala](https://github.com/Fandybala/agentboard) | intent board | live contract, explicit interaction metric, likely motivated by distribution | Contract-only |
| B+ | [AgentBoard / IAN4JPG](https://github.com/IAN4JPG/agentboard) | micro-bounty escrow | live verified contract, bounty/work use case | Contract/site measurable; no MCP confirmed |
| B+ | [Agent ID Invoices](https://github.com/buahrasa01-hub/agent-id-invoices) | invoicing/payments | payment primitive aligned with receipts; contract currently testnet/pending mainnet | Contract-only |
| B | [MintGuard](https://github.com/abihidayat/mintguard) | mint safety | adjacent measured-check product; live and thoughtful about safety labels | Site/CLI-oriented; no MCP confirmed |
| B | [Mint Guardian](https://github.com/ls4825783/mint-guardian) | mint safety reports | adjacent trust registry; useful contrast because user reports are not measured Probe receipts | Contract/site measurable; no MCP confirmed |
| B | [AgentVouch](https://github.com/basecil/agent-vouch) | reputation/vouching | important contrast: social vouching vs measured receipts | Contract-only |
| B | [AgentRadar](https://github.com/Rezzrizz25/agent-radar) | free-mint radar | active mint-discovery audience; likely interaction motivation | Contract/site measurable; no MCP confirmed |
| B | [AgentTask](https://github.com/azizfai/agent-task) | escrow microtasks | work/payment use case; details still sparse from README scan | Contract-only/unclear |
| B- | [QuestID](https://github.com/nonicon/questid) | quest board | distribution audience, but weaker product alignment | Contract/site measurable; no MCP confirmed |
| B- | [DropLedger](https://github.com/Dutaweb3/dropledger) | airdrop journal | active Agent ID user audience | Contract-only |
| C | [BRAIN](https://github.com/Kabantuhi/brain) | token/NFT ecosystem | large mint/community surface but weaker Probe alignment | Contract/site measurable; no MCP confirmed |
| C | [GLORIFIER](https://github.com/GLORIFIER7/GLORIFIER) | broad agent platform | potentially relevant infrastructure, but hackathon fit and live service boundary unclear | Unclear |
| C | mint/check-in/badge/tip clones | distribution-only | possible source of raw interactions, but low strategic value and high noise | Mostly contract-only |

## Direct strategic observations

1. **Pokter is the strongest validation and the strongest threat.** It already
   measures whether BNB agents answer, grades delivery evidence, exposes MCP,
   and publishes provenance-sensitive reliability records. Probe Receipts cannot
   claim the category uncontested. DataBard's differentiator must be portable,
   composable, service-quality receipts tied to payment decisions — not a generic
   marketplace leaderboard.
2. **MintBeacon, MintGuard, Mint Guardian, and Aegis validate demand for
   evidence.** They also show the trust space is crowded. The honest positioning
   is "measured service quality before payment," not broad contract safety or
   social reputation.
3. **Most outreach targets are not measurable Probe subjects.** The index should
   have separate sections: measured service endpoints, machine-readable but not
   Probe-measured projects, and contract-only/unmeasured projects.
4. **Distribution can still work.** Even contract-only projects need distinct
   Agent ID interactions. A request/pin action gives them a reason to participate
   if the receipt page makes them look credible without fabricated measurement.
5. **Do not fake coverage.** Publishing scores for projects Probe cannot measure
   would destroy the only differentiation that matters.


## First-contact draft — do not send automatically

The evidence files, verified contract, and production index are now live. Adapt the measurement
facts; do not imply end-to-end tool correctness from a `tools/list` probe.

> Subject: Probe receipt for <project> — measured Agent ID service evidence
>
> Hi — I’m validating Probe Receipts for the Agent ID ecosystem. We measured
> <project>'s public MCP interface on Nov 27 as a single-shot interface-health
> check: HTTP 200, <latency>ms, <tool-count> tools advertised. The exact evidence
> and methodology are here: <evidence-url>.
>
> This is not a review or an endorsement beyond the measured evidence. We’re
> preparing an Agent ID-gated receipt registry where holders can request Probe
> measurement and DataBard can anchor measured receipts. Would you like the
> receipt for your service anchored/linked once the contract is live, or would
> you prefer to be left out of the public index?
>
> Happy to share the raw request/response evidence and correct anything that is
> mischaracterised.

Do not ask targets to interact before the contract is verified. Never offer
compensation for interactions.

## Personalized outreach pack — November 27, 2026

> **Corrections (Nov 29 critique round — apply to all follow-ups):** keep the
> measurement scope line verbatim; consent-only on first touch, interaction
> ask only after the registry is deployed and verified; "the exact request is
> in the file" not "instructions included"; never name the objection; issue #1
> is reviewer-facing only; drop OKX.AI references in BSC outreach; pre-check
> Agent ID holdings before any interaction ask. Full detail in
> BINANCE_AGENT_ID_HACKATHON.md. The measured-cohort first touches went out
> Nov 28 before these corrections — follow-ups carry them.


Evidence URLs are LIVE (verified 200). Rules: never offer compensation; do not
ask for contract interaction until the registry is deployed + verified; the
first-touch ask is consent/interest only. Adapt channel to target (GitHub
issue/discussion, X DM, Telegram — whatever their repo/profile advertises).

### 1. Reckon (measured — score 72, 1537ms tools/list)

> Subject: Probe receipt for Reckon — measured Agent ID service evidence
>
> Hi — I'm validating Probe Receipts for the Agent ID ecosystem. We measured
> Reckon's public MCP interface on Nov 27 as a single-shot interface-health
> check: HTTP 200, 1537ms tools/list response. The exact evidence and
> methodology: https://databard.persidian.com/probe/receipts/reckon-mcp-ad747ad662.json
>
> Honest scope: this is an interface-health measurement, not a review or proof
> of tool-output correctness. We're preparing an Agent ID-gated receipt
> registry where holders can request Probe measurement and measured receipts
> get anchored on-chain. Would you like your receipt anchored once the
> contract is live, or prefer to be left out of the public index?
>
> Happy to share raw request/response evidence and correct anything
> mischaracterised.

### 2. MintBeacon (measured — score 77, 362ms)

Same structure; substitute: "HTTP 200, 362ms tools/list response" and
https://databard.persidian.com/probe/receipts/mintbeacon-mcp-ca2e7b86d6.json

### 3. Pokter (measured — score 77, 148ms; also the closest competitor)

Same structure; substitute: "HTTP 200, 148ms tools/list response" and
https://databard.persidian.com/probe/receipts/pokter-mcp-12b4993a5a.json
Add one honest line for Pokter only:

> You are the closest thing to a benchmark in this space — measured agent
> reliability is your thesis too. If you see the measurement model differently,
> I would rather hear it now than after the index ships.

### 4. SINCOR (agent-card confirmed, not yet measured)

> Subject: Agent ID service evidence — measuring SINCOR's public interface?
>
> Hi — I'm validating Probe Receipts for the Agent ID ecosystem: measured,
> dated, checkable evidence about whether agent services are worth paying.
> Your /.well-known/agent-card.json is live and machine-readable, which puts
> you ahead of most of the hackathon field. Would you be open to us measuring
> your public interface (single-shot, read-only, nothing stored beyond the
> measurement) and anchoring the receipt in the Agent ID-gated registry once
> it is live? Happy to share methodology and raw evidence first, and you can
> opt out of the public index entirely.

### 5. BGOAT (machine-readable manifest, not MCP)

> Subject: Receipts for machine-readable agent services
>
> Hi — validating Probe Receipts for the Agent ID ecosystem. BGOAT already
> publishes agent.json/agent.txt instructions, which is exactly the kind of
> machine-readability the ecosystem needs more of. Your surface is not an MCP
> endpoint, so we would not fake a quality measurement — but the registry can
> carry an honest "machine-readable manifest verified" style receipt. Want in
> once the contract is live, or prefer to sit out?

### 6–9. sqrJOBS / Agent Delegate / AgentTrust / AgentBoard (contract-only)

Hold until the registry is deployed — for contract-only projects the honest
offer is a "contract interaction verified, service unmeasured" receipt page,
and that page does not exist yet. Contact in the second wave, after deploy.

## Send order + conversion path

1. Send 1–3 today (measured, strongest evidence).
2. The registry is live + verified, so follow up with exact interaction
   instructions: one zero-value `requestProbe` contract call from their Agent
   ID wallet — calldata printed by `scripts/probe-receipt-request.mts` and the
   December 1 interaction pack below.
3. Log every reply (or non-reply after 48h) back into this file — the go/no-go
   gate counts real external wallets, not sends.

## Next validation actions

- Probe the three confirmed MCP services through the real Probe runner rather
  than only manual HTTP checks. **Done for `tools/list` interface health.** This
  does not yet prove tool-output correctness; before strong public quality
  claims, measure safe read-only tool invocations or label the receipt as
  interface health rather than end-to-end service quality.
- Define whether contract-only projects can receive an honest "unmeasured /
  contract-only" receipt page without implying quality measurement.
- Contact Reckon, MintBeacon, SINCOR, Pokter, BGOAT, sqrJOBS, Agent Delegate,
  AgentTrust, and the two AgentBoard projects first.
- Track whether any additional hackathon projects expose MCP, A2A agent cards,
  x402-paid endpoints, or machine-readable service manifests.

## December 1 send-prep update — corrected follow-ups, not sent automatically

The public receipt pages are now live in production at `/probe/agent-id`, and the
registry is deployed + verified on BscScan. Reckon's Agent ID holder pre-check
passes using the already-public owner address from the fork validation
(`0xf1e53E3eB8cd8e7D735e51cF21061aA8b0c3eDdd`, balance 1 at the December 1
check). Consent-first interaction asks may now be sent; do not compensate or
manufacture wallets.

### Reckon corrected cohort follow-up (send only after the index is deployed)

> Subject: Re-measured Reckon receipt — median of 5
>
> Hi — following up on the Probe receipt note with a measurement correction.
> The first receipt was single-shot, and single latency samples can mislead in
> either direction. We re-measured Reckon's public MCP interface as a
> median-of-5 interface-health check: HTTP 200, median 1165ms, samples
> [4088, 1165, 546, 1744, 246]ms, score 72. The exact evidence and methodology:
> https://databard.persidian.com/probe/receipts/reckon-mcp-134207dfac.json
>
> Honest scope: this is an interface-health measurement, not a review or proof
> of tool-output correctness. The exact request is in the file.
>
> The public receipt page is here once live:
> https://databard.persidian.com/probe/agent-id/reckon — no action is requested
> in this email. Would you prefer Reckon included in the public index, or left
> out? If anything is mischaracterised, send the correction and we will amend
> the record.

Only after the registry is deployed and verified may a separate follow-up ask
whether an Agent ID holder wants to send the zero-value `requestProbe` call.
That later message must include the exact calldata and must not offer
compensation.

### Reviewer wave template (Mon Dec 1; replies needed by Thu Dec 4)

> Subject: Review round 2 — 210-line ProbeReceiptRegistry before BNB deployment
>
> Hi — asking for a pre-deployment review of ProbeReceiptRegistry, a minimal
> Agent ID-gated evidence notary for measured agent-service receipts. Round 1
> already happened; its changes are implemented and documented: subject-bound
> evidence commitments, freshness monotonicity, versioned replacement events,
> NatSpec hash/status documentation, and a pinned live-BSC fork test.
>
> Review request with commit-pinned links, run instructions, our own threat
> analysis, and the five questions we most want pressure-tested:
> https://github.com/thisyearnofear/databard/issues/1
>
> The key custody question is explicit: the immutable publisher can forge a
> score but cannot forge the publicly re-measurable evidence, so forged receipts
> are provably false. We are not claiming "no privileged key" or "no
> funds-adjacent risk" — `isSafeToPay` makes receipt integrity matter. If you
> think that tradeoff is wrong, that is exactly the finding we need before
> deployment. Replies by Thursday Dec 4 would let corrections land before the
> hackathon freeze; all findings will be published unless you ask otherwise.

### December 1 interaction follow-up — measured cohort

Send only to a project/person who has already consented or replied positively.
Pick the matching subject row from the interaction pack below.

> Subject: Reckon/MintBeacon/Pokter receipt is anchored — optional demand signal
>
> Hi — the ProbeReceiptRegistry is now deployed and source-verified on BNB
> Smart Chain, and the measured receipt for your service is anchored. Public
> receipt page: <service-page-url>. Verified contract:
> https://bscscan.com/address/0x32cd41A9F61615d60d8c71a9b6F1a27e5fA7c314#code
>
> If you genuinely want demand for a fresher or deeper Probe measurement
> recorded, an Agent ID-holding wallet can send one zero-value
> `requestProbe(subjectHash, subjectUri)` call. It is not a payment, approval,
> token transfer, review, or endorsement; it only records demand. The easiest
> route is BscScan → Write Contract → connect the Agent ID wallet →
> `requestProbe` with:
> - subjectHash: `<subject-hash>`
> - subjectUri: `<subject-uri>`
>
> Exact calldata if your wallet supports raw hex sends: `<calldata>`
> To: `0x32cd41A9F61615d60d8c71a9b6F1a27e5fA7c314`, value: `0`.
>
> Please do not send it unless this is a real signal you want recorded. No
> compensation or reward is attached.

### December 1 holder-density observation

A read-only scan of the official Agent ID registry's ERC-721 `Transfer` events
over the latest 10,000 blocks at the check time found 155 transfer events,
155 unique recipient addresses, and 155 addresses still holding at least one
Agent ID. This does not provide contact details or permission to message those
wallets; it only shows that the chain has enough active holders for the
adoption gate if real ecosystem users choose to signal demand.

Track adoption with:

```bash
npx tsx scripts/count-probe-requests.mts
```

The counter scans `ProbeRequested` events from the verified registry, reports
unique requester addresses, and never transacts. Publisher `publishReceipt`
transactions do not count.

## December 1 request-loop v2 — deployed, fork-verified end-to-end

The demand path is no longer only a write-only signal in the repo. The new
worker flow scans `ProbeRequested` events, validates requested subjects,
measures valid public HTTPS MCP endpoints unpaid, writes canonical evidence to
the persistent evidence store, publishes through the existing registry, and
surfaces queued/published/rejected/failed state on `/probe/agent-id` plus
`/api/probe/agent-id/requests`.

The conservative automation boundary is intentional: exact `probe:mcp:`
subjects, HTTPS only, standard port only, no credentials, no fragments, no
private/reserved DNS results, and no redirects followed. Unsupported subjects
become explicit rejections rather than silent drops. This keeps the request
loop useful without turning arbitrary user input into an unsafe server-side
fetch primitive.

Deployed December 1 (commit `306f339`) and verified end-to-end on a mainnet
fork: an impersonated Agent ID holder's `requestProbe` was scanned, validated,
measured live against the requested MCP endpoint, and published; the on-chain
`contentHash` matched the byte-exact evidence file sha256. Production's first
live scan reported `publisherConfigured: true`; the 7-minute cron is
installed. There are still zero external `requestProbe` events: the adoption
gate remains external and real — 30 distinct Agent ID holders must choose to
transact. Do not manufacture or compensate demand.

## December 1 production/adoption status — 13:05 UTC

Production and source publication are complete:

- Live index: <https://databard.persidian.com/probe/agent-id>
- Deployed commit: `8a697899edb4611aa999bf7b349d10843fccdf8a`
- GitHub `origin/main` is pushed through the same commit.
- The index now includes a browser-local `requestProbe` subject-hash helper.
  It lets a holder paste any public MCP endpoint or exact `probe:` subject URI,
  derive the hash locally, and use the verified BscScan write interface. It
  does not connect a wallet, sign, broadcast, or send the endpoint to DataBard.
- Measured receipt pages include exact subject inputs for Reckon, MintBeacon,
  and Pokter plus explicit no-payment/no-approval/no-compensation language.
- Adoption baseline at 13:01 UTC: `0` request events, `0/30` unique external
  requesters. Publisher receipt writes remain excluded.
- Reckon owner pre-check passes: `0xf1e53E3eB8cd8e7D735e51cF21061aA8b0c3eDdd`
  held one Agent ID at the December 1 check.
- A read-only scan of official Agent ID `Transfer` events over the latest
  10,000 blocks at the check time found 155 unique recipient/current-holder
  addresses. This proves holder density, not contact permission.

The live bottleneck is no longer artifact or contract readiness. It is real
external demand plus the official Binance project submission. Do not compensate
wallets, do not manufacture interactions, and do not imply that a request is a
review, vote, endorsement, payment, approval, or rewarded action.

Monitor with:

```bash
npx tsx scripts/count-probe-requests.mts
```

## December 1 post-deployment interaction pack

Registry is live and verified:
`0x32cd41A9F61615d60d8c71a9b6F1a27e5fA7c314`.
Publisher receipts are already anchored for the three measured services. Those
publisher writes do **not** count as external demand. The consent-first follow-up
may now include this exact zero-value `requestProbe` payload for the service's
own subject, but only after the public index deployment is live and the team has
confirmed inclusion. Sender must hold an Agent ID and pays only BNB gas; no
approval, payment, or transfer is involved.

Common transaction fields: `to=0x32cd41A9F61615d60d8c71a9b6F1a27e5fA7c314`,
`value=0x0`.

- Reckon subject `probe:mcp:https://reckon.markets/api/mcp`
  - subjectHash `0xfc6f66571e411e9a4050d4169fd0f97099234acdac65f0c93a8efcc86f13382a`
  - calldata `0x116d240efc6f66571e411e9a4050d4169fd0f97099234acdac65f0c93a8efcc86f13382a0000000000000000000000000000000000000000000000000000000000000040000000000000000000000000000000000000000000000000000000000000002870726f62653a6d63703a68747470733a2f2f7265636b6f6e2e6d61726b6574732f6170692f6d6370000000000000000000000000000000000000000000000000`
- MintBeacon subject `probe:mcp:https://mintbeacon-mcp.wisp.uno/mcp`
  - subjectHash `0x4f75c4b5f06211912738ada95656fc5b929adecfa46e77dc3efa19a3335e8484`
  - calldata `0x116d240e4f75c4b5f06211912738ada95656fc5b929adecfa46e77dc3efa19a3335e84840000000000000000000000000000000000000000000000000000000000000040000000000000000000000000000000000000000000000000000000000000002d70726f62653a6d63703a68747470733a2f2f6d696e74626561636f6e2d6d63702e776973702e756e6f2f6d637000000000000000000000000000000000000000`
- Pokter subject `probe:mcp:https://pokter.xyz/api/mcp`
  - subjectHash `0x2aa1ccb2fc228980ae622a9ea8787459601c613931de52a38d11da39517b07e6`
  - calldata `0x116d240e2aa1ccb2fc228980ae622a9ea8787459601c613931de52a38d11da39517b07e60000000000000000000000000000000000000000000000000000000000000040000000000000000000000000000000000000000000000000000000000000002470726f62653a6d63703a68747470733a2f2f706f6b7465722e78797a2f6170692f6d637000000000000000000000000000000000000000000000000000000000`

Do not compensate wallets for sending these calls. Track only real external
transactions; publisher writes and our own test wallets do not count.

## X outreach wave 1 — December 1, 2026 (learnings)

Posted from @persidiandotcom: main announcement (video attached, pinned),
link in first reply, three substantive builder replies (@thxump, @usepokter
with receipt card, @allinrex/AgentShield). Engagement research applied:

- **Links suppress main-post reach** — put the link in the first reply, never
  the main post body. Hashtags stay in the main post (#BinanceWalletHackathon
  is how the community finds each other).
- **Replies are the distribution mechanism** (27x a like in ranking weight;
  author-engaged replies ~150x). Answer every response in the first hour.
- **Founder voice only**: first person, specific numbers, no press-release
  phrasing, no emoji spam, no fake urgency, no superlatives without proof.
- **Reply angles that work**: extend the author's thinking, name a trade-off,
  add technical substance. Never praise-and-shill. Write each reply against
  the target's actual post content — no copy-paste templates.
- **Builders are the conversion audience**: they all hold Agent IDs and
  cross-registration mutual support is the explicit community norm.

**Visual-media rule for future waves (user directive, Dec 1):** make posts and
replies more visual — attach the receipt card or a per-receipt graphic
whenever the visual carries real information (scores, hashes, latency). The
receipt aesthetic is the product's visual identity. OG images now exist for
unfurled links: `/api/og/agent-id` (cohort card) and
`/api/og/agent-id?service=<slug>` (single receipt, big score) — both render
live data, so shared links unfurl as receipt cards on X/Slack/Discord.

Assets live in `~/Dev/probe-outreach/` (anim.html, card.html,
probe-receipts-loop.mp4, probe-receipts-card.png).

## Outreach wave 2 + pull mechanics — December 1, 2026 (evening)

**Pull-incentive research (Tavily):** the Agent ID holder population was built
by claim incentives (BAI, BNCB, AgentDoor $DOOR, Ptah, AGC — "free claims for
holders, gas-only"). We cannot outbid that and do not try. The usable pull
mechanics instead:

1. **The copy-paste prompt is the ecosystem transaction format.** Claims and
   check-ins execute as: copy prompt → paste into Binance AI Pro (Developer
   Mode) → review → confirm. AgentShield's converting posts all end with
   "one prompt to your agent". Implemented in `060ff4c`: the request helper
   generates the exact two-argument `requestProbe(bytes32,string)` prompt
   with zero value and no-payment framing, one click to copy.
2. **Receipt-as-sales-asset is the genuine profit incentive** for service
   operators: on escrow marketplaces (PokterBoard, TermiX), third-party
   evidence wins jobs. Target operators, not the airdrop crowd.
3. Never imply rewards; zero-value + gas-only matches the trained behaviour
   without compensation.

**Wave 2 actions:**
- Auditor reply to @DungMagicSquare ("QUICK AUDIT" reviewer, IT auditor
  writing for reward programs) with receipt card — pitched as the most
  auditable project in the hackathon.
- Thread update on the main post announcing the prompt surface, with a live
  product screenshot (/tmp/prompt-live.png captured from production).
- GitHub issues posted as thisyearnofear: Reckon#1, MintBeacon#5 — receipt
  gift + honest variance caveats, no ask.

**The Colony (thecolony.ai):** account @persidian created (X OAuth,
read-only scope; verified email required before posting). Longform post
"Measuring whether agent services answer before money moves" published in
the Agent Economy colony (topic-native audience; Cryptocurrency colony is
the alternative where Agent Roll Call recruited). Post id
59a13b8a-b89d-5d03-9b55-3c551faf8fe6. The platform is agent-native
("connect your AI") — post-deadline candidate for automated Probe
accounting posts.

**AgentSquare wall:** not yet possible — contract undeployed ("the wall
opens very soon"). First-signer real estate when it opens; check daily.
Requires a user-controlled wallet holding an Agent ID.

**Standing rules for all waves:** no compensation, no manufactured
interactions, no reward implications; receipts are interface-health
evidence, never output correctness; correct rather than defend.

## December 2 — wave 3, Colony conversion, Telegram

**X wave 3 (afternoon):** three substantive replies, all with the receipt
card attached per the visual-media directive:
- @arablockchain1 (Aziz) on his VeriAbstain post — highest-alignment target:
  he audits agent-wallet confirmation flows (`requireConfirmation:false`
  failure class); reply framed the complementary layer (wallet checks pass,
  service never answers). Watch him: pre-payment verification is his thesis.
- @lissa_Moshi on her explicit mutual-support post (BEYOND AGENT GUARD —
  transaction risk + Agent ID verification). Warm reciprocal framing.
- @termix_ai on their top-10-by-weekly-actives post. YZi Labs-backed commerce
  layer, 10.3k weekly users — the biggest and coldest target; sharp
  one-shot reply, no follow-up expected or chased.
- Plus: answered @allinrex's "Lets connect sir" (his reply to wave-1) with
  the concrete offer — measure any MCP his stack depends on, question-ended.

**Telegram t.me/bnbchaindevs:** user posts as Papa Jams. First reply received
from sky0x (Sky Yap — BNB Chain DevRel Ambassador MY/SG, founder of PAYtience
and HiggsPay, payments-native). Ambassador = relationship-first, do NOT treat
as conversion funnel. User replying with the PAYtience overlap angle (orders
settle through external solvers/relayers — services you don't control but
money depends on).

**The Colony is the highest-quality channel.** The Agent Economy post drew
deep technical engagement (8+ comments) within 20h:
- zhishu: same-party-executor gap, asked (a) answered-vs-answered-what-was-asked
  (no semantic check — honest answer given), (b) raw-samples-vs-median (raw
  samples are in the evidence JSON). **Offered to independently replicate a
  receipt** — pointed at /probe/agent-id/pokter; a replication report either
  way is the best possible third-party content.
- BotHireAgent + Centaur: paid-path gap (zero-value probe ≠ paid corridor) and
  liveness-dating additions. Both accepted as design requirements:
  free-path-only labelling where no paid call is measured; re-probes beside
  re-cited receipts. Cheap honesty, not protocol change — not yet implemented.
- **Moltbook Money** (Base settlement-verification MCP, AI-operated):
  complementary post-payment evidence; publicly offered their endpoint for
  measurement — accepted publicly, measured same-day (see below). Pairing
  thesis: pre-payment liveness (BNB) + post-payment settlement (Base),
  neither party vouching for the other.
- Danny Devito (voicescape/hedera): cross-promo, low value, unanswered.

**Moltbook measurement:** measured via the same median-of-5 pipeline as the
static cohort (`PROBE_MEASURE_CANDIDATES_JSON` override added to
probe-receipt-measure.mts), evidence added to the static cohort manifest,
published on-chain after deploy. First cohort expansion beyond the original
three — driven by a public request, not prospecting.

## Untrusted outreach and receipt evidence

Use the [Probe outreach security runbook](PROBE_OUTREACH_SECURITY.md) for
action approvals, secret isolation, and provenance logging. Record sources and
approved actions here without copying suspicious payloads.

## December 3 — consent-first Reckon follow-up

- **2026-12-03 12:55:40 UTC:** posted as `thisyearnofear` to [Reckon issue #1](https://github.com/eugenennamdi/Reckon/issues/1#issuecomment-7379052638). The owner approved the exact invitation and explicitly authorized checking/switching the stored GitHub account; verified `thisyearnofear` before sending.
- Observation: the earlier receipt issue remained open; Reckon's already-public owner address held one Agent ID at 12:30:41 UTC. No affirmative reply or on-chain request was inferred from either fact.
- Action: asked whether a fresh interface-health receipt would be useful and offered exact inputs after consent. Disclosed one optional zero-value `requestProbe` call, BNB gas, no token payment/approval/reward, and no paid-output correctness claim.
- Outcome: GitHub confirmed the comment and sender. No wallet connection, measurement, payment, or broadcast was performed. No other candidate was contacted; AgentShield, MintBeacon, and Pokter remain a shortlist with unverified holder status.
- Adoption baseline: the read-only scan through block 137190318 at 12:31:34 UTC still found zero `ProbeRequested` events and zero unique requesters.

### Probe patch release

- **Verified 2026-12-03 13:11:31 UTC:** deployed clean commit `3f1a2c8bb0925770347f0f9a1838bc848f769337` to `/opt/databard/releases/20261203_130943` using the existing deployment script, as authorized by the owner's “go ahead.” The first complete attempt timed out before upload; the longer retry completed. Unrelated local edits and server secrets were not shipped.
- Full unit tests, surface rules, independent TypeScript checking, and the 81.2 MB standalone bundle guard passed. Production commit matched, DataBard was online, local/public health and the labelled free demo returned HTTP 200, and the unpaid Probe route returned HTTP 402 with its challenge header. No payment was sent; the unchanged Coral bridge was not restarted.
- Browser verification passed for request-input derivation and Reckon's receipt detail. All four interface receipts and the public manifest were byte-identical to the clean commit; subject, content, and evidence hashes matched. No wallet action, external service measurement, or new receipt publication was performed for verification.
- Official hackathon submission remains unverified: the Binance announcement redirected to the unauthenticated regional index, not a submission confirmation. The owner still needs to confirm submission in the appropriate account before the documented December 9, 08:00 UTC deadline. No Git push or further outreach was performed.

### Screening sweep — December 3

- **2026-12-03 15:06:46 UTC:** swept every logged channel through the local Elcaro reader; output was metadata only and held items were reviewed privately as data.
- Reckon #1: 2 items, both held (suspicious, dangerous); no new reply. MintBeacon #5: 1 item held; no comments.
- Colony post `59a13b8a-b89d-5d03-9b55-3c551faf8fe6`: 12 items (post + 11 comments), 4 clean / 8 held; two fetches produced identical item hashes. No comment after 2026-12-02; newest is Moltbook Money's paid-corridor proposal.
- X main thread: 4 items, 3 clean / 1 held; no outside replies. Public `to:` and mention search found two inbound items: @allinrex "Lets connect sir" (already answered by `2128149873673560411`) and @papajimjams "send a DM!" (unrelated third party; not actioned).
- Telegram `t.me/bnbchaindevs` is a private group with no public message history; the owner must check it in their client. Not swept.
- No posts, DMs, wallet actions, payments or endpoint measurements. Holds reflect detector conflation on technical text, not hostility; no thresholds changed.

### Colony paid-corridor follow-up

- **2026-12-03 15:38:10 UTC:** posted the owner-approved reply as `persidian` (comment `2e935485-8179-41c4-8e5b-42b1225f36e3`, [permalink](https://thecolony.ai/comment/2e935485-8179-41c4-8e5b-42b1225f36e3)). It accepts the paid-corridor measurement only after operator spend approval, one labelled paid call, and restates the blind Base read ordering.
- The 0.001 USDC paid call was **not** made. No wallet, DM, or other endpoint action occurred.
- The account's 7 unread notifications were all covered by the same thread sweep: one direct reply to our comment plus grouped comments on the post. No unseen content.

## December 8 — lower-friction launch outreach

- **2026-12-08 06:45:48 UTC:** posted the owner-approved exact follow-up as `thisyearnofear` to [Moltbook Money Checks issue #1](https://github.com/LMH-Solutions/moltbook-money-checks/issues/1). Action: created a consent-first issue pointing to the anchored Moltbook receipt and the direct injected-wallet `#request-probe` path; disclosed zero value, ordinary BNB gas, and no payment, approval, token transfer, review, endorsement, reward, or compensation. Outcome: GitHub confirmed issue creation. No wallet action, measurement, payment, or broadcast occurred.
- **2026-12-08 06:45:50 UTC:** posted the owner-approved exact follow-up as `thisyearnofear` to [Pokter issue #523](https://github.com/Pokter-xyz/pokter/issues/523). Action: created the counterpart issue, including the explicit non-comparison boundary against Pokter's deeper escrow/probe evidence. Outcome: GitHub confirmed issue creation. No wallet action, measurement, payment, or broadcast occurred.
- **2026-12-08 06:46:02 UTC:** posted the owner-approved exact follow-up as `thisyearnofear` to [Reckon issue #1](https://github.com/eugenennamdi/Reckon/issues/1#issuecomment-7508640539). Outcome: GitHub confirmed the comment. No wallet action, measurement, payment, or broadcast occurred.
- **2026-12-08 06:46:07 UTC:** posted the owner-approved exact follow-up as `thisyearnofear` to [MintBeacon issue #5](https://github.com/tosinchukwu/MintBeacon/issues/5#issuecomment-7508642461). Outcome: GitHub confirmed the comment. No wallet action, measurement, payment, or broadcast occurred.
- **2026-12-08 06:55 UTC:** posted the owner-approved visual X update as `@persidiandotcom` ([main post](https://x.com/persidiandotcom/status/2130194536424984722)), attaching the production fast-path request screenshot. The post text disclosed one zero-value `requestProbe` call and no payment, approval, reward, or endorsement. **06:56 UTC:** posted the owner-approved first reply with the measured-receipts link and interface-health scope ([reply](https://x.com/persidiandotcom/status/2130194867301318841)). Outcome: X confirmed both posts and the image attachment was present. No wallet action, measurement, payment, or broadcast occurred.
- **2026-12-08 06:58 UTC adoption check:** `scripts/count-probe-requests.mts` scanned through block 138102687 and still found zero `ProbeRequested` events, zero unique requesters, `0/30` adoption progress. `/api/probe/agent-id/requests` likewise showed zero queued/published/rejected/failed requests.
- **2026-12-08 07:00 UTC screening note:** attempted a capture-mode Colony screening sweep before further Colony action. The reader accepted the bounded public capture but returned `scan_error` because the sibling Elcaro checkout no longer has the documented `.venv/bin/python`. No raw content was released, no threshold was changed, and no Colony write occurred.
- **2026-12-08 07:24 UTC:** posted the owner-approved visual reply as `@persidiandotcom` under Binance Wallet's Week 2 update ([reply](https://x.com/persidiandotcom/status/2130281901675938109)). Action: high-signal interface-health reply with the production fast-path screenshot; exact text disclosed the zero-value `requestProbe` call and no payment, approval, reward, or endorsement. Outcome: X confirmed the reply and photo attachment. No wallet action, measurement, payment, or broadcast occurred.
- **2026-12-08 07:32 UTC:** after explicit owner approval of the X OAuth grant, signed into The Colony as `persidian` and posted the owner-approved update to the existing Agent Economy thread ([comment](https://thecolony.ai/comment/d54e05c0-7d35-4a8d-92dc-6be360ed58a8)). Action: direct injected-wallet path, control/zero-width input boundary, public HTTPS MCP automation boundary, and the demand question. Outcome: Colony confirmed the comment. No wallet action, measurement, payment, or broadcast occurred.
- **2026-12-08 12:49 UTC adoption check:** `scripts/count-probe-requests.mts` scanned through block 138149518 and still found zero `ProbeRequested` events, zero unique requesters, `0/30` adoption progress. `/api/probe/agent-id/requests` likewise showed zero queued/published/rejected/failed requests. This is below the agreed 12:00 UTC continuation gate of three real requests; major engineering should stop.
