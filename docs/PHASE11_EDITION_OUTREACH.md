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
