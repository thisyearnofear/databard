# Hyper Elements Template Challenge — opportunity note

> **Status:** SUBMITTED Nov 29, 23:42 UTC and final at 23:45 UTC (deadline 23:59) — [discussion #450](https://github.com/hyper-elements/hyper-elements/discussions/450), repo [thisyearnofear/receipted-benchmark-scorecard](https://github.com/thisyearnofear/receipted-benchmark-scorecard). Both Page and Email surfaces shipped from one typed audit object; validation/refusal states are the centerpiece; fixtures use real multi-sample probe data. Both surfaces pass @hyper-elements/lint zero-error; email client-tested through renderInEmailClients (Outlook/Outlook.com/Gmail/Apple Mail previews committed, zero errors across 7 variants). Reproduction verified from a clean clone.
> **template() conversion — deliberately not rushed:** at 23:47 a native `template()` conversion was attempted at user request and abandoned in-window on evidence: (1) the enforcement rules (sourced benchmarks, wellformed receipts, null-score semantics) need a custom `ElementsPlugin` under `rules.plugins.other` — a real build, not a 10-minute one; (2) the field system confirmed in-window (`prop.text`, `prop.image`, `field.image`, `field.slot`) does not obviously fit the structured audit object (benchmark arrays, nested receipt, nullable score); flattening would strip the enforcement that makes the entry non-generic. Correct call verified: the verified entry stands rather than a half-working native shell.
> **Post-deadline follow-up (planned):** convert to native `template()` properly — scalar fields or `open()` markers, a custom honesty plugin carrying the enforcement rules, values files per fixture — transparently labelled in the discussion as post-deadline iteration. Value even if judges exclude it: gallery-adoptable format is what maintainers can actually merge.
> **Deadline:** November 29, 2026, 23:59 UTC.
> **Official announcement:** <https://github.com/hyper-elements/hyper-elements/discussions/209>
> **FAQ:** <https://unlayer.notion.site/Hyper-Elements-Template-Challenge-FAQ-4170ceb4c8e180ddb512d69e3792585d>
> **Submission:** GitHub Discussion in `Challenge Submissions` on `hyper-elements/hyper-elements`.
> **Decision rule:** this note is evidence for a go/no-go decision, not approval to build.

## Opportunity

Hyper Elements is running a small template challenge: five $100 prizes, winning templates added to the official gallery. A valid entry needs a public repository, a clear README with a screenshot/GIF/video, an explanation of how Hyper Elements is used, reproduction instructions, and a submission discussion. Live deployment is optional; entries can be updated until the deadline.

Judging is originality, design quality, practical value, effective use of Hyper Elements, and execution. Complexity is not the goal. When assessed on November 28, the field was crowded with generic report/audit kits and “one JSON file → email + page + PDF + image” submissions. DataBard should not enter a generic audit report.

## Why DataBard fits

DataBard's north star is public accounting: **reports people share and agents call — every finding dated, receipted, and checkable.** That is unusually well matched to a template challenge because the template itself can enforce the honesty rules instead of merely styling a report.

The reusable concept is:

> **Receipted Benchmark Scorecard** — one audit or public-finding object becomes a dated, benchmarked artifact whose evidence receipt and caveats travel with it across surfaces.

This supports the Public Record Identity direction in `docs/PLAN.md`: report pages as dated filings, the receipt as the seal, and no simulated verification states.

Useful existing material:

- `src/lib/audit-report.ts` — `AuditReport`, benchmark sourcing, nullable score, caveats, honest “not assessed” states.
- `src/app/audit/report/[sessionId]/page.tsx` — current report presentation.
- `src/lib/evidence-receipt.ts` and `tests/evidence-receipt.unit.ts` — canonicalization, tamper detection, preimage verification, malformed-input handling.
- `docs/PORTABLE_EVIDENCE.md` — receipt semantics and limits.
- `docs/STRATEGY.md` — verifiability as the brand; honest labels over impressive demos.

## Template thesis

Do not lead with “AI-generated report.” Lead with **a finding that can be checked**.

Natural outputs, in priority order:

1. **Page** — the public filing / verification surface.
2. **Email** — delivery of the same dated finding to the buyer or operator.
3. **Document** — a board-ready brief, only if caveats and sources remain legible.
4. **Canvas** — a compact scorecard image, only if it cannot be mistaken for a complete verification.

A smaller, excellent Page + Email entry is better than four rushed outputs.

## Guardrails the template should enforce

These should be encoded through Hyper Elements `template()` fields, validation, themes, and CLI checks:

- `score: null` renders as **not assessed**, never as zero and never as a visually implied pass.
- Every benchmark must carry a source URL; unsourced benchmark claims are refused.
- Caveats are first-class content whenever present, not removable fine print.
- Demo or fixture data is labelled as such; live evidence is never implied.
- A receipt may claim integrity only. It must not claim source truth, issuer authentication, or chain inclusion unless the input actually contains those proofs.
- No number may be hand-written into the design outside the typed audit object.
- Recommended actions must derive from supplied findings/benchmarks; empty inputs cannot produce confident recommendations.
- Missing evidence is rendered as unknown, never as a clean bill of health.

Use fixtures for at least: a complete benchmarked audit, an audit with no internal score, an audit with no benchmark results, a malformed/tampered receipt rejection case, and a caveated partial audit.

## Tavily and reproducibility

`src/lib/audit-report.ts` can use Tavily to research benchmark citations, but the challenge artifact must be reproducible without private credentials. If live research is used to seed examples, commit the resulting benchmark fixtures and links. Do not require `TAVILY_API_KEY` at render time, and never commit a key.

## Packaging guidance

Prefer a small dedicated public repository over asking judges to clone the full production app. It may copy the narrow report/receipt types and link back here as the source project. If the work happens inside this repository, isolate it from the production Next.js bundle; Hyper Elements is not automatically a product dependency merely because it is useful for the challenge.

The README is part of the artifact. Put the strongest render near the top, make reproduction work in a few commands, include the exact Hyper Elements usage, and commit example outputs so a judge does not need DataBard production data, payment state, Tavily, or chain RPC access.

## Competitive posture

Report and audit submissions are crowded. DataBard's defensible edge is the combination of:

- nullable/honest assessment states;
- source-bound benchmarks;
- first-class caveats;
- evidence-receipt semantics with explicit limits;
- a public-record visual identity rather than dashboard export styling.

If those constraints are removed, the entry becomes another AI report template and should not be submitted.

## Go/no-go gate

Enter only if all are true:

1. A first Hyper Elements render is working within about two hours of starting.
2. Validation/refusal states are central, not an afterthought.
3. The design reads as a dated public filing, not as a generic dashboard PDF.
4. The final README can honestly explain the schema and reproduction without live services or secrets.
5. The entry can be submitted before the deadline and improved afterward if time remains.

If the result becomes a generic “data health report” with decorative score graphics, stop. That is crowded and does not serve DataBard's public-accounting mission.
