# Phase 11 edition outreach — December 2026

Prepared 2026-12-08 from the live public Superteam Earn listings API
(observed 2026-12-08T17:00:16Z; 603 sponsor names in the response).
Status: **prepared only — no outreach sent**.

This is the manual first-10 test required by Phase 11: send one flattering,
verifiable preview per day, then measure whether preview → share → new preview
actually loops. Do not turn this into a batch blast.

## Product readiness caveat

Preparing this list exposed a real conversion defect: the report claimed to
lead with each sponsor's strongest rank, but submission rank was not considered
in the headline. That hid the strongest evidence for several high-engagement
sponsors — Catoff was shown as #18 by listings even though it ranks #3 by
builder submissions.

Report computation v2 now includes submission rank in headline selection. Until
that change is deployed, production preview pages may not match the strongest
claim in this table. Either deploy v2 before starting outreach or begin only
with targets whose production headline is already strong.

## Selection rules

- Pick pages whose subjects have a credible reason to share: top rank, high
  reward volume, or unusually strong builder demand.
- Mix chapters and non-chapter sponsors so the test does not measure only one
  audience type.
- Exclude Superteam UK because it is the `/superteam` showcase, not a sale.
- Exclude the parent `Superteam` account for now: it is central to the data
  source and needs a more careful relationship-first approach.
- Exclude Ranger despite its #1 reward rank: one very large listing is a weak
  repeat-customer signal and a poor first test of the normal edition motion.
- Treat X handles as unverified unless already present in `SPONSOR_HANDLES`.
  A wrong tag is worse than no tag.

## First 10 sequence

The order deliberately alternates chapters and non-chapter sponsors. Metrics
are rounded as the report presents them; submissions are entries, not unique
builders.

| Day | Sponsor | Strongest v2 claim | Evidence snapshot | Preview | Why this target |
|---:|---|---|---|---|---|
| 1 | Superteam Nigeria | Leads the Earn economy on builder submissions | 54 listings · $146.6K · 4,575 submissions; #1 chapter by rewards | https://databard.persidian.com/earn/superteam-nigeria | Strongest all-around chapter proof; verified Earn sponsor; handle already in product registry |
| 2 | Catoff | #3 by builder submissions in the Earn economy | 19 listings · $8.1K · 2,632 submissions; ~139 submissions/listing | https://databard.persidian.com/earn/catoff | Smaller sponsor with exceptional demand density; good test of whether niche winners share |
| 3 | Superteam Brasil | #2 by listings in the Earn economy | 84 listings · $108.6K · 2,240 submissions; #3 chapter by rewards | https://databard.persidian.com/earn/superteam-brasil | High-volume chapter with a simple, credible public ranking |
| 4 | Jupiter | #2 by builder submissions in the Earn economy | 39 listings · $10.1K · 3,170 submissions; ~81 submissions/listing | https://databard.persidian.com/earn/jupiter | Major ecosystem sponsor; tests whether a large team responds to builder-demand evidence |
| 5 | Superteam Ukraine | #2 of 32 chapters by reward volume | 68 listings · $129.8K · 1,640 submissions | https://databard.persidian.com/earn/superteam-ukraine | Strong investment and volume story; verified chapter |
| 6 | Greed Academy | #4 by builder submissions in the Earn economy | 15 listings · $16.0K · 2,484 submissions; ~166 submissions/listing | https://databard.persidian.com/earn/greed-academy | Very high demand density; useful smaller-sponsor contrast to Jupiter |
| 7 | Superteam Germany | #5 of 32 chapters by reward volume | 37 listings · $70.3K · 2,128 submissions; ~58 submissions/listing | https://databard.persidian.com/earn/superteam-germany | Strong reward rank plus unusually good builder demand |
| 8 | Areta | #3 by reward volume in the Earn economy | 3 listings · $137.1K · 147 submissions | https://databard.persidian.com/earn/areta | Sharp high-value outlier; handle already in product registry; tests whether service providers share evidence |
| 9 | Superteam Vietnam | #6 by listings in the Earn economy | 49 listings · $50.8K · 1,126 submissions; #6 chapter by rewards; one live listing at observation time | https://databard.persidian.com/earn/superteam-vietnam | Strong chapter story with current activity, making the preview timely |
| 10 | Tars | #18 by builder submissions in the Earn economy | 9 listings · $30.9K · 1,237 submissions; ~137 submissions/listing | https://databard.persidian.com/earn/tars | Verified Earn sponsor, high demand density, handle already in product registry |

Bench if a target is already published, unreachable, or asks to opt out:
Roaster (#6 by submissions), Streamflow Finance (#9 by submissions), Crafts
(#8 by reward volume), Superteam India (#8 chapter by rewards), Superteam
Malaysia (#7 chapter by rewards), BAXUS (#25 by reward volume, handle already
in product registry).

## First-touch template

Use the sponsor's real strongest claim from the live page at send time, not
this frozen table if the data has moved.

Subject: `[Sponsor]` in the Earn economy — `[strongest claim]`

> Hi [Name],
>
> We turned [Sponsor]'s public Superteam Earn data into a dated, checkable
> report:
>
> [preview link]
>
> The current finding: [strongest claim]. The page also breaks down listings,
> stablecoin-denominated rewards, submissions, and recent/open opportunities.
> Every number carries an evidence receipt so anyone can inspect the calculation
> instead of trusting a screenshot.
>
> If useful, you can pin it as a dated edition with a permalink and share card
> for $25. If not, the free preview is still yours to read.
>
> One question: did this surface something you didn't already know?
>
> — [sender], DataBard

Rules:

- One send per day. No batching, no incentives, no engagement bait.
- Verify the production page before sending. If the headline is wrong or the
  source label is unexpected, do not send.
- Do not tag an unverified handle. Use a bare name until the handle is proven.
- Ask the single learning question; do not pitch audio, dashboards, or custom
  work.
- A non-response is a result. Do not follow up more than once.
- Log outcome here the same day.

## Pre-flight verification — 2026-12-09 (all clear, ready to send)

Production re-verified against the live site before the first send. Report
computation v2 (submission-rank headline selection) is confirmed deployed —
the caveat in "Product readiness caveat" above is resolved.

| Day | Sponsor | Go/no-go | Live headline (verified 09 Dec 2026) | Handle status |
|---:|---|---|---|---|
| 1 | Superteam Nigeria | **go** | "leads the Earn economy on builder submissions" — 54 listings · $146.6K · 4,575 submissions | @SuperteamNG in registry |
| 2 | Catoff | **go** | "#3 by builder submissions in the Earn economy" — 19 listings · $8.1K · 2,632 submissions | bare name |
| 3 | Superteam Brasil | **go** | "#2 by listings in the Earn economy" — 84 listings · $108.6K · 2,240 submissions | bare name |
| 4 | Jupiter | **go** | "#2 by builder submissions in the Earn economy" — 39 listings · $10.1K · 3,170 submissions | bare name |
| 5 | Superteam Ukraine | **go** | "#2 of 32 chapters by reward volume" — 68 listings · $129.8K · 1,640 submissions | bare name |
| 6 | Greed Academy | **go** | "#4 by builder submissions in the Earn economy" — 15 listings · $16.0K · 2,484 submissions | bare name |
| 7 | Superteam Germany | **go** | "#5 of 32 chapters by reward volume" — 37 listings · $70.3K · 2,128 submissions | bare name |
| 8 | Areta | **go** | "#3 by reward volume in the Earn economy" — 3 listings · $137.1K · 147 submissions | @areta_io in registry |
| 9 | Superteam Vietnam | **go** | "#6 by listings in the Earn economy" — 49 listings · $50.8K · 1,130 submissions | bare name |
| 10 | Tars | **go** | "#18 by builder submissions in the Earn economy" — 9 listings · $30.9K · 1,237 submissions (~137/listing density is the real story; mention it in the body) | @tarsprotocol in registry |

Pre-flight checks run against production:

- All 10 pages HTTP 200, source labelled live from Superteam Earn's public
  listings API, evidence instrumentation present (`data-evidence-hash` on the
  integrity strip), observation timestamp 09 Dec 2026.
- All 10 OG cards render real PNGs (61–73 KB) with the correct per-target
  claim, rank numeral, and chapter-race chart — spot-checked Nigeria and
  Catoff visually; both cards lead with the v2 headline.
- `/api/editions` confirms zero published editions — no target needs benching.
- `/api/verify/evidence` healthy for report input: `integrity-only` status,
  payload/result/listings hashes returned, honest not-available labels on
  replay and preimage checks for live previews.
- Data drift vs. the frozen table above is trivial (Vietnam submissions
  1,126 → 1,130). Use the live numbers at send time regardless.

## Send-ready first-touch copy (fill `[Name]`/channel at send time)

**Day 1 — Superteam Nigeria**
Subject: Superteam Nigeria in the Earn economy — leads on builder submissions

> Hi [Name],
>
> We turned Superteam Nigeria's public Superteam Earn data into a dated, checkable report:
>
> https://databard.persidian.com/earn/superteam-nigeria
>
> The current finding: Superteam Nigeria leads the Earn economy on builder submissions — 54 listings, $146.6K in USD rewards, 4,575 builder submissions. The page also breaks down open opportunities and the chapter race over time. Every number carries an evidence receipt so anyone can inspect the calculation instead of trusting a screenshot.
>
> If useful, you can pin it as a dated edition with a permalink and share card for $25. If not, the free preview is still yours to read.
>
> One question: did this surface something you didn't already know?

**Day 2 — Catoff**
Subject: Catoff in the Earn economy — #3 by builder submissions

> Hi [Name],
>
> We turned Catoff's public Superteam Earn data into a dated, checkable report:
>
> https://databard.persidian.com/earn/catoff
>
> The current finding: Catoff ranks #3 by builder submissions in the Earn economy — 2,632 submissions across 19 listings, roughly 139 per listing. For a smaller sponsor that is exceptional builder demand. Every number carries an evidence receipt so anyone can inspect the calculation instead of trusting a screenshot.
>
> If useful, you can pin it as a dated edition with a permalink and share card for $25. If not, the free preview is still yours to read.
>
> One question: did this surface something you didn't already know?

**Day 3 — Superteam Brasil**
Subject: Superteam Brasil in the Earn economy — #2 by listings

> Hi [Name],
>
> We turned Superteam Brasil's public Superteam Earn data into a dated, checkable report:
>
> https://databard.persidian.com/earn/superteam-brasil
>
> The current finding: Superteam Brasil ranks #2 by listings in the Earn economy — 84 listings, $108.6K in USD rewards, 2,240 builder submissions. Every number carries an evidence receipt so anyone can inspect the calculation instead of trusting a screenshot.
>
> If useful, you can pin it as a dated edition with a permalink and share card for $25. If not, the free preview is still yours to read.
>
> One question: did this surface something you didn't already know?

**Day 4 — Jupiter**
Subject: Jupiter in the Earn economy — #2 by builder submissions

> Hi [Name],
>
> We turned Jupiter's public Superteam Earn data into a dated, checkable report:
>
> https://databard.persidian.com/earn/jupiter
>
> The current finding: Jupiter ranks #2 by builder submissions in the Earn economy — 3,170 submissions across 39 listings. The page also shows how that demand compares to chapters and other sponsors over time. Every number carries an evidence receipt so anyone can inspect the calculation instead of trusting a screenshot.
>
> If useful, you can pin it as a dated edition with a permalink and share card for $25. If not, the free preview is still yours to read.
>
> One question: did this surface something you didn't already know?

**Day 5 — Superteam Ukraine**
Subject: Superteam Ukraine in the Earn economy — #2 of 32 chapters by reward volume

> Hi [Name],
>
> We turned Superteam Ukraine's public Superteam Earn data into a dated, checkable report:
>
> https://databard.persidian.com/earn/superteam-ukraine
>
> The current finding: Superteam Ukraine ranks #2 of 32 chapters by reward volume — 68 listings, $129.8K in USD rewards, 1,640 builder submissions. Every number carries an evidence receipt so anyone can inspect the calculation instead of trusting a screenshot.
>
> If useful, you can pin it as a dated edition with a permalink and share card for $25. If not, the free preview is still yours to read.
>
> One question: did this surface something you didn't already know?

**Day 6 — Greed Academy**
Subject: Greed Academy in the Earn economy — #4 by builder submissions

> Hi [Name],
>
> We turned Greed Academy's public Superteam Earn data into a dated, checkable report:
>
> https://databard.persidian.com/earn/greed-academy
>
> The current finding: Greed Academy ranks #4 by builder submissions in the Earn economy — 2,484 submissions across 15 listings, roughly 166 per listing. That is among the strongest demand-density ratios in the economy. Every number carries an evidence receipt so anyone can inspect the calculation instead of trusting a screenshot.
>
> If useful, you can pin it as a dated edition with a permalink and share card for $25. If not, the free preview is still yours to read.
>
> One question: did this surface something you didn't already know?

**Day 7 — Superteam Germany**
Subject: Superteam Germany in the Earn economy — #5 of 32 chapters by reward volume

> Hi [Name],
>
> We turned Superteam Germany's public Superteam Earn data into a dated, checkable report:
>
> https://databard.persidian.com/earn/superteam-germany
>
> The current finding: Superteam Germany ranks #5 of 32 chapters by reward volume — 37 listings, $70.3K in USD rewards, 2,128 builder submissions. Every number carries an evidence receipt so anyone can inspect the calculation instead of trusting a screenshot.
>
> If useful, you can pin it as a dated edition with a permalink and share card for $25. If not, the free preview is still yours to read.
>
> One question: did this surface something you didn't already know?

**Day 8 — Areta**
Subject: Areta in the Earn economy — #3 by reward volume

> Hi [Name],
>
> We turned Areta's public Superteam Earn data into a dated, checkable report:
>
> https://databard.persidian.com/earn/areta
>
> The current finding: Areta ranks #3 by reward volume in the entire Earn economy — $137.1K in USD rewards across just 3 listings. Every number carries an evidence receipt so anyone can inspect the calculation instead of trusting a screenshot.
>
> If useful, you can pin it as a dated edition with a permalink and share card for $25. If not, the free preview is still yours to read.
>
> One question: did this surface something you didn't already know?

**Day 9 — Superteam Vietnam**
Subject: Superteam Vietnam in the Earn economy — #6 by listings

> Hi [Name],
>
> We turned Superteam Vietnam's public Superteam Earn data into a dated, checkable report:
>
> https://databard.persidian.com/earn/superteam-vietnam
>
> The current finding: Superteam Vietnam ranks #6 by listings in the Earn economy — 49 listings, $50.8K in USD rewards, 1,130 builder submissions, with live opportunities open right now. Every number carries an evidence receipt so anyone can inspect the calculation instead of trusting a screenshot.
>
> If useful, you can pin it as a dated edition with a permalink and share card for $25. If not, the free preview is still yours to read.
>
> One question: did this surface something you didn't already know?

**Day 10 — Tars**
Subject: Tars in the Earn economy — the demand density story

> Hi [Name],
>
> We turned Tars' public Superteam Earn data into a dated, checkable report:
>
> https://databard.persidian.com/earn/tars
>
> The current finding: 1,237 builder submissions across 9 listings — roughly 137 submissions per listing, one of the strongest demand-density ratios in the Earn economy. Every number carries an evidence receipt so anyone can inspect the calculation instead of trusting a screenshot.
>
> If useful, you can pin it as a dated edition with a permalink and share card for $25. If not, the free preview is still yours to read.
>
> One question: did this surface something you didn't already know?

## Outreach log

| Date UTC | Sponsor | Channel/contact evidence | Exact link sent | Opened? | Shared? | Publish intent? | Reply/learning |
|---|---|---|---|---|---|---|---|
|  |  |  |  |  |  |  |  |

## Decision gate

After 10 sends:

- **Loop evidence:** at least 3 shares, and at least 1 shared preview produces
  a new preview open from another sponsor.
- **Revenue evidence:** 3 real customer publishes remains the stronger Phase 11
  target, but do not explain away zero shares just because one purchase occurs.
- **Negative result:** if nobody shares or replies, write the post-mortem
  before building more edition features. The likely questions are whether the
  artifact is flattering enough, whether the sponsor is the right audience,
  and whether $25 pinned permanence solves a real problem.
