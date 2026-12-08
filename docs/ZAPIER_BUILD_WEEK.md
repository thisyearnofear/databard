# Zapier Build Week — distribution channel assessment

> Assessed 2026-11-25 (Build Week Day 3). 250 free Zapier MCP calls/day per
> account until **5 Jan 2027, noon ET**. Status: assessed, not entered — small
> dogfood value, real strategic signal.

## What Zapier MCP is (and isn't) for DataBard

Zapier MCP is an **outbound rail**: an agent calls it to act inside a user's
Gmail, Slack, Sheets, Calendar. It is not an inbound channel — Zapier users do
not discover DataBard through it. That distinction decides the fit.

DataBard's own thesis is that insights exist but don't land — execs don't open
dashboards. We already solve delivery with the weekly digest (Resend/webhook),
the Monday signup, and Slack/email output. Zapier MCP doesn't replace any of
that for production volume (the 250/day cap rules it out as a per-user delivery
layer). What it offers is narrower and still useful:

1. **A zero-build integrations demo.** "DataBard posts your Monday finding into
   Slack / appends it to a Google Sheet / emails it" is currently a webhook
   config story. Through Zapier MCP it's a one-sentence demo — and Sheets in
   particular is where the exec audience actually lives.
2. **A dogfood loop for the league + probe verdicts.** A saved skill —
   *"every Monday, pull the published probe verdicts and the league edition,
   append rows to my tracking Sheet, email me the delta"* — is the ops habit we
   already run manually, formalised at zero cost during the free window.

## The honest strategic signal

The interesting thing about Build Week isn't the challenge — it's the evidence
that **MCP-connected assistants are becoming the delivery layer for business
users**. 1.5M tasks ran through Zapier MCP in its first two days. The users
driving that are exactly the "exec who won't open Looker" persona. DataBard's
A2MCP tools (`databard_health_check`, `databard_briefing`) are already shaped
for that world — the question Build Week answers cheaply is whether a
spreadsheet-and-email-native user will actually consume a data-health finding
when it arrives inside their existing apps. If yes, that argues for prioritising
the Sheets/Slack surfaces in the GTM ladder; if the dogfood feels hollow, that's
a cheap negative result.

## Fit with existing rails

- `EMAIL_WEBHOOK_URL` already accepts Zapier webhooks inbound — that direction
  is done. Build Week is the reverse direction (agent → Zapier actions).
- No code changes needed: everything above is prompt-level. Do not build a
  Zapier-specific adapter; the 250/day cap makes it a dead end at volume, and
  the MCP surface we already expose is the durable artifact.
- If a skill is saved, the artifact worth keeping is the **screenshot of a
  Monday finding landing in a plain Google Sheet** — that's GTM evidence for
  the exec persona, reusable in the pitch regardless of Zapier.

## Verdict

Worth one afternoon during the free window as a dogfood + GTM-signal exercise.
Not a hackathon entry, not a delivery-layer dependency, no new code.
