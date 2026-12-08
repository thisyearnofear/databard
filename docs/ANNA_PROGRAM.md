# Anna Founding Builder Program — DataBard plan

**Program:** Anna (Anima AI OS) × DoraHacks — <https://dorahacks.io/hackathon/2349/detail> ·
rules: [forum topic 205](https://forum.anna.partners/t/turn-your-ai-agents-apps-into-recurring-monthly-grants-join-the-anna-ai-os-founding-builder-program-up-to-80k-month-pool/205)
(read 2026-11-16) · developer docs: <https://anna.partners/llms-full.txt>.
Review lessons come from Brume on the same builder account
(`brume/docs/ANNA.md` §12).

## Status: v0.1.6 submitted for review — v0.1.5 superseded

**Where things stand:** Anna's candidate QA review of v0.1.4
(version_id 3075) came back **Fix & retest — not approved**: two P1s
(contact counts conflated rows with distinct emails; Keep-A plus Drop on
the same expired duplicate could silently erase the whole member) and two
P2s (history could compare different sheets with the same headers;
`member_id` inferred as a date/name). v0.1.5 fixed those defects; v0.1.6
then hardened the same trust class materially before submission.

Server release state, verified after submission on 2026-12-01:

- working draft pushed at revision 7;
- immutable **v0.1.6** cut as `version_id 3116`;
- metadata and six refreshed screenshots synced;
- `anna-app apps submit-review databard` succeeded;
- server state is `pending_review`, with **v0.1.6 pinned as the review
  candidate**;
- v0.1.5 remains immutable as `version_id 3112` but is superseded for this
  review round. The captured server-state record is
  `anna/evidence/v0.1.6-submission.txt`;
- the owner sent the review-response email covering the four findings, the
  v0.1.6 evidence, the cloud-pass result, the pre-review mention-resolution
  caveat and the share-upload platform question.

v0.1.6 includes the v0.1.5 review fixes plus:

- first-class metric semantics: every sensitive count carries a stable key,
  unit, explicit scope (`row`, `contact`, `candidate` or `cell`), exact
  definition and deterministic safe phrasing shared by scorer, prompt,
  audit, UI, comparison and tests;
- a visible Trusted counts glossary, so exact row/contact/member-candidate
  meanings do not depend on model wording;
- row-oriented unique-member-candidate collapse and stricter email/date/id
  inference;
- apply-time impact preview plus row-free machine-readable apply receipts
  containing start/final rows, category counts, exact decision metadata
  (including keep/both choices), whole-group removals and the output CSV
  SHA-256 — never member values;
- explicit sheet identity UX: prior private nicknames are offered, match or
  new-baseline state is visible before Run, and materially changed column
  shapes carry a caution; matching headers alone never count as identity;
- seeded property/fuzz coverage for inference, contact metrics, duplicate
  collapse, decision-impact prediction, conflict blocking and decision-order
  independence;
- release-gate and reviewer-rehearsal automation.

Verification before submission: `cd anna && npm run release-gate` passed end
to end and wrote `anna/evidence/release-gate.json` — scorer drift,
whitespace, root typecheck, strict manifest validation, 119/119 Anna
unit/module tests plus 26/26 smoke checks, root unit tests, 33/33 browser QA
checks, evidence generation and rehearsal validation. The v0.1.6 reviewer
rehearsal pack has 60 captured artifacts (59 hashed files plus the
self-listing manifest), 51/51 rehearsal checks, and is packaged as
`anna/evidence/databard-anna-v0.1.6-evidence.zip`.

Post-submit Cloud Agent pass: **core pass with a repeated pre-review
app-discovery caveat**. Using ego browser, immutable v0.1.6 was installed
fresh, the exact `anna-apps/papa/databard/0.1.6/index.html` window opened
after explicit app-id correction, the messy sample completed with the
corrected trusted-count semantics, close/reopen checkpoint Resume worked,
and the checkpoint cleared after completion. `#DataBard` still did not
resolve unaided pre-review; evidence and caveats are in
`anna/evidence/v0.1.6-cloud-pass/`. The fake-host pack and the cloud pass
are complementary evidence, not interchangeable.

Historical v0.1.4 submission note: v0.1.4 was submitted via
`apps submit-review` on 2026-11-30. The reply email covering the resolve
flow, the fresh-install test and the share-upload platform gap was sent
the same day. Two account-side cleanups were also done: the wrong
auto-memories were deleted from anna.partners/memory, and the working
narration model is BYOK Nebius (`byok:nebius/zai-org/GLM-5.3-Flash`).
Re-verify the chat→open path once a fixed candidate is listed.

## Historical: the 2026-11-29 decision — build v0.1.3 first, then reply

Anna's Nov 29 reply to the v0.1.2 resubmission is not a rejection — it is a
co-design prompt: move from *finding* issues to *resolving* them. Their
example: two event-registration records with the same email but different
information should be grouped, explained, suggested (which to keep), and
confirmed by the user; expired records should name the date field and
validation rule; confirmation should gate the export, with the cleaned copy
and change log after. Owner decision: build it to a quality the platform
would feature as an example, re-verify locally, then reply.

v0.1.3 (built 2026-11-29; cut and then superseded by v0.1.4 — see Status):

- **The resolve queue** (`anna/bundle/groups.js`, new): rows that share a
  normalised email but disagree are grouped with their differing fields
  side by side; rows whose newest date is over 365 days old are queued as
  expired with the date column and rule that aged them out. Exact duplicate
  rows are still auto-merged — there is nothing to decide.
- **Repair split by intent** (`bundle/repair.js`): differing same-email rows
  are no longer silently dropped (first-occurrence-wins would discard
  information); they surface as review items with `reviewExtraRows`.
- **Masked model facts**: the model payload gains `reviewItems` —
  `maskedReviewPayload()` emits labels (A/B/…), column names, day counts
  and presence flags, capped at 8 groups. **No cell value ever reaches the
  model** — the grouping facts are masked, so the privacy promise holds in
  the resolution step, not just the reporting step.
- **Audited per-item decisions** (`bundle/reading.js`): the contract gains
  `decisions: [{item, choice, why}]` — the model's call per queue item for
  the stated purpose. The audit checks the item exists, the choice is one
  the item allows, and the reason adds no figures or names the payload does
  not have. A dropped decision falls back to the deterministic rule, never
  to an unaudited pick. Deterministic rules: duplicate → newest dated row
  wins, tie → fuller row; expired → keep (a person is never auto-dropped).
- **Confirm-gated export** (`bundle/app.js` + shell): the queue renders per
  item with why-flagged, the suggestion (model's audited call or rule) and
  Keep A / Keep B / Keep both (or Keep / Drop) choices; Apply merges the
  confirmed picks, re-saves the record with per-decision provenance in the
  change log, and unlocks Copy/Download. Cap: 20 cards rendered, Apply
  covers the rest with the same rule.
- **Freshness check names its date field** (`src/lib/community-health.ts`,
  regenerated into the bundle): `newest entry, from "joined_at", is N days
  old — rule: newer than 90 days passes, older than 180 fails`. The
  deterministic half of Anna's expired-record example; also hardens the
  web `/community` report.
- `app.json` → 0.1.3, description rewritten resolve-first; screenshots
  re-planned around the queue (`resolve-520`, `resolve-390`).
- Tests: `anna/test/groups.mjs` (new — masking, suggestion ordering, apply
  provenance), `repair.mjs` (differing-dupe split), `reading.mjs`
  (decisions contract + audit), `smoke.mjs` (review wire carries no member
  value), `browser-qa.mjs` (queue renders, export gated until Apply,
  expired rows with their rule, model decision override + audited
  fallback, 44px review buttons).

### Ecosystem round, same day — store research → share + history + category

Ego-browser pass over the live store (66 apps) and the forum changelogs
found: the Data category has four apps, none overlapping DataBard; ratings
are untouched ("★ 0.0, no reviews" on every listing); the platform shipped
`share.*` (public, account-free share links with an Open-in-Anna growth
loop) and `conversation.*` on Nov 20/27; quota-hungry review paths get apps
rejected (Meme Lab). Actions taken in the same v0.1.3 cut:

- **Public share card** (`bundle/card.js` + `bundle/share.js`): "Share
  report" publishes the reading as one self-contained HTML file through
  `files.upload_init → PUT → upload_finalize → share.publish`
  (manifest `ui.host_api.share: true`). The card shows the score, checks,
  reading, change log and an explicit "never a row of the underlying
  sheet" line; the record is aggregates-only, so the card cannot leak
  member data even by accident. Errors map to honest one-liners
  (20-pub limit, quota, rate).
- **Earlier-checks history** (`recovery.listReadings` + home screen):
  the newest is the existing "Last reading" card; earlier checks list
  below it, newest first, one click reopens any of them. ItinAI parity,
  and the retention loop the grant tiers pay on.
- **Listing move**: category `productivity` → **`data`** (four non-
  overlapping competitors instead of a crowded shelf); screenshots
  reordered resolve-first; description adds the share and history
  features.
- Fake host + fake SDK grew `files.*` (presigned PUT against an in-memory
  store) and `share.*`, so the whole publish path runs in QA and captures
  with zero quota.

P0 resubmit sequence — all done: local suites green → real-model prompt
check → recordings re-made → `capture-listing.mjs` → six screenshots
uploaded → `apps push` (r4) + `apps cut 0.1.3` → fresh-install Cloud Agent
pass (found the share blocker) → share removed, r5 push + `apps cut 0.1.4`
(version_id 3075) → r5 fresh-install pass → `apps submit-review` → reply
to Anna sent 2026-11-30.

### Verification, 2026-11-29 (local, all green)

- `anna npm test` — 82 unit tests (incl. the new `groups.mjs`: masking,
  suggestion ordering, apply provenance) + smoke 25 checks (review wire
  carries no member value; a grounded model decision survives the audit)
- `anna npm run test:browser` — 30 checks (new: the resolve queue gates the
  export until Apply; expired rows queue with their date column and rule;
  a model decision overrides the rule and an unauditable one falls back to
  it; 44px review buttons in the mobile checklist)
- Real model (Reflection Beam, own key): 4/4 narrated across
  messy/stale × sponsor/invite, 0 dropped fields on the final run; the
  decisions are genuinely purpose-driven — keep the newer, fuller duplicate
  for sponsor numbers, drop the two 381/411-day rows for sponsor reporting
  but keep them for invites ("age alone does not make a member dead
  weight"). The `decisions` output truncated at 4096, so review runs now
  start at the sync ceiling (8192): `stale/invite` narrates on the first
  call, no truncation.
- Recordings re-made (`messy-sponsor-straight` carries a `group-1 → B`
  decision; `stale-handover-roast` keeps both expired rows) and the six
  listing images re-captured at 520/390px — `resolve-520`/`resolve-390`
  lead, the receipt shots show the applied decisions and the published
  `shares.anna.page` link, and the home shots show the seeded history.
- `npx tsc --noEmit`, `npm run test:unit` (109 checks, incl. the shared
  `community-health` contract), `anna-app validate --strict` — all pass.
- Ecosystem round verification, later the same day: `anna npm test` —
  93 unit + smoke 30 (share card self-contained/escaped/no member value,
  publish flow, reading history); `test:browser` — 32 checks (share
  publishes a public card with the privacy line and no member value,
  second press copies instead of republishing, history reopens any
  reading); captures re-run with the share link and history visible.
- **Real-harness pass** (`anna-app dev --storage aps`, real APS + real LLM
  bridge, driven in ego-browser): `listReadings` lists the account's real
  Nov-24 readings — the history and since-last-check work against live
  storage; the resolve queue, apply and the freshness rule text all render
  against the real host. `files.upload_init` returns
  `{upload_id, put_url, headers:{Content-Type}, expires_at, r2_key}` —
  `share.js` was corrected to `put_url` + host headers (the defensive
  fallback correctly reported the mismatch before the fix). The
  browser→R2 PUT is **CORS-blocked from every browser origin, including
  `https://anna.partners`** — the earlier "preflight 204" note was wrong
  (re-checked live from the production dashboard on Nov 29: plain GET and
  OPTIONS to `r2.cloudflarestorage.com` both throw `TypeError: Failed to
  fetch`; the bucket carries no CORS rules for the web origin). See the
  Cloud Agent pass below — the share card was removed for v0.1.4. The harness LLM
  bridge failed with upstream **402** (account model quota spent —
  known since Nov 24): the app degraded to the honest unnarrated report
  with the queue, apply and diff all fully functional on zero quota —
  the robustness claim proven live. The fresh-install Cloud Agent pass
  will need LLM quota (BYOK or top-up) for a narrated run.

### Cloud Agent pass, 2026-11-29/30 — share card removed, v0.1.4

Fresh-install pass on the production Cloud Agent (dashboard → installed draft
r4 = 0.1.3, BYOK model `byok:nebius/zai-org/GLM-5.3-Flash` after the account's
SandBase quota hit 0 and the Venice key turned out inactive):

- **The core flow works live**: messy sample → sponsor purpose → Run →
  score 86/100, findings, freshness check names its date column and rule
  ("joined_at 58 days — newer than 90 passes, older than 180 fails");
  narration passed the reading contract; the reading saved and appears in
  history (`databard/readings` in the storage UI). One transient
  `storage.set` flake surfaced the retry-save path, which recovered.
- **The resolve queue — the reviewer's own example — works**: the duplicate
  group shows masked facts, why it is flagged ("2 rows share an email but
  disagree in 2 columns"), the audited suggestion ("keep B — newest
  joined_at wins"), Keep A/B/both, nothing merges before confirm, and
  Apply → "1 decision confirmed, 1 row removed", cleaned copy 10→9 rows,
  per-decision change log.
- **The share card cannot work in any browser window — platform gap.**
  `files.upload_init` returns a presigned `put_url` on
  `r2.cloudflarestorage.com`, but the browser→R2 PUT is CORS-blocked from
  the web dashboard origin (verified live; R2 carries no CORS for it).
  Alternatives probed via the dev harness (`/api/session/call` against real
  APS): `upload.inline` (only with an **empty** `purpose` — the whitelist
  rejects everything else) lands in `exec-uploads/…/user_artifact` with
  content-disposition attachment, invisible to `files.list`; and
  `share.publish` accepts only finalized app-file paths, no inline
  content. So no host-side write path into the shareable namespace exists
  for browser windows today.
- **Decision (user-approved)**: v0.1.4 ships **without** the share button
  — removed from the bundle (`share.js`, `card.js`, `btn-share`, the
  `ui.host_api.share` manifest flag, the share QA checks and the share
  capture step; code stays recoverable in git at `22ecaba`). The reply to
  Anna states this openly and asks for the intended browser upload path.
- **Chat agent note**: with GLM 5.3 Flash the chat explored instead of
  opening the app, and reported the open tool answering "not installed"
  for the draft install (the app *is* on `/apps/installed` and opens from
  the desktop). On Nov 24, with listed v0.1.2 installed, the fixed reply +
  open path worked — so this is expected to resolve once v0.1.4 is listed.
  Re-verify after listing.
- Suites after the removal: 84 unit + 26 smoke + 31 browser QA,
  `anna-app validate --strict` pass; listing shots re-captured without the
  share link; `app.json` → 0.1.4 with the share paragraph dropped from the
  description.

### Historical: v0.1.1 rejection, 2026-11-21

Anna rejected v0.1.1 (app 939, version 2400). The developer team's feedback
identified a missing logo and screenshots, checks too limited to offer useful
data-specific repair guidance, and an AI role too close to narrating fixed
validations. They explicitly requested a full Cloud Agent test from a fresh
install before resubmitting. Local QA and listing assets on disk do not meet
those requirements.

Do not infer member headcount from distinct emails or attendance from
registrations. Test substantive diagnosis against real decisions. The
[contact-import pilot and independent sponsor research](CONTACT_IMPORT_PILOT.md)
are discovery, not fixes sufficient to pass review. For a new candidate, add
the logo and screenshots to the actual listing, then test the exact cut from
fresh install through a useful diagnosis and repair recommendation.

## Diagnosis, 2026-11-24

The reviewer named four things. Mapped to code, in order of how hard they are
to fix:

### 1. The AI is not load-bearing (structural)

`bundle/reading.js` sends `reportPayload()` to one `llm.complete` and gets back
four prose fields (`headline`, `claim`, `risk`, `steps`). `auditReading()`
then deletes any figure, quoted name, email or URL that is not already in the
report. If the prose fails, the UI shows the deterministic report with an
honest line.

So the app's primary value — the score, the checks, the findings — is
delivered by `community-health.js` with no model at all. The model is a
constrained copywriter over a finished result. Anna's rule is "Primary value
must depend on AI reasoning or workflows; superficial chatbot add-ons do not
qualify." The reviewer's sentence, "AI role too close to narrating fixed
validations", is an accurate description of this file, not a misunderstanding.

The chat addendum compounds it: the visible assistant reply is a fixed
sentence, so the conversational surface is a doorman too.

### 2. Repair guidance is generic by construction

`community-health.js` emits six checks (volume, identity, completeness,
duplicates, contactable, freshness) with canned `actions`. Because rows never
leave the window, nothing in the output names a row. The result screenshot
says "Merge the duplicate in `email`" — not which duplicate. A reviewer using
their own file gets advice they could have written themselves. That is
"checks too limited to offer useful data-specific repair guidance."

The privacy promise is real and worth keeping. The fix is to do the repair
**in the window**: produce a cleaned file and a change log, so the guidance
is specific without the rows moving.

### 3. The mobile checklist fails on paper

`manifest.json` declares `form_factors: ["desktop", "mobile"]`, which makes
every row of Anna's mobile table a hard gate ("a failed row blocks approval").
Before 2026-11-24 the bundle failed at least three rows:

| Row | State before |
|---|---|
| Do not override the shell `viewport` meta | `index.html` declared its own — fails the grep check |
| Safe-area handling (`env(safe-area-inset-*)` or `--anna-safe-area-*`) | no token anywhere in `app.css` |
| Touch targets ≥ 44×44 pt | `.purpose/.tone/.ghost-btn/.sample-btn` at `min-height: 36px`, `.textlink` at 40px |

### 4. Listing and test process

- No logo asset exists; the eight screenshots were never uploaded to the
  Developer Console, and `sync-meta` only patches name/tagline/description.
- The submission skipped the fresh-install Cloud Agent pass the reviewer
  asked for (account quota was spent).
- The reading was validated on Reflection Beam, not Gemini 3 Flash (Anna's
  default).
- Captures were 1280px wide — the app window is 520×560 — so they read as a
  website, not an app.

### Portfolio context

`anna-app apps list` shows four apps on the account, all rejected: `databard`
(939), `doorknock` (938), `brume` (582, 24 versions), `whoware` (585). Grants
are per-builder portfolio, so another DataBard version adds review history
before it adds grant upside.

## Work plan, 2026-11-24

Ordered so the cheap mechanical gates clear first, then the structural fix.

### P0 — mechanical (must clear before any resubmission)

- [x] Remove the bundle's own `viewport` meta (`bundle/index.html`)
- [x] Safe-area padding via `--anna-safe-area-*` with an `env()` fallback
      (`bundle/app.css`)
- [x] Raise every core control to ≥44×44 (`bundle/app.css`)
- [x] Re-run the 320px walkthrough in `test/browser-qa.mjs` and assert the
      safe-area token, 44px targets and no viewport meta
- [x] Logo asset (`listing/logo-512.png`) + `sync-meta --logo` — uploaded
      2026-11-24 (`cdn.anna.partners/production/app-logos/939-databard/…`)
- [x] Six listing captures at the real window width (520px desktop, 390px
      mobile), replacing the 1280px set
- [x] Six screenshots uploaded 2026-11-24 — `app.json` `screenshots` array +
      `apps sync-meta` (the CLI supports it after all: local paths upload to
      the CDN and the ordered URL list is PATCHed; verified in the console —
      six `app-screenshots/939-databard/*.webp` URLs on the listing record)
- [x] Fresh-install Cloud Agent pass on the resubmission cut — done
      2026-11-24 via BYOK (quota workaround): `Install v0.1.2` from the
      console, `#DataBard` mention in a fresh chat → agent opened the app
      window and correctly stated the privacy boundary (it can't see rows
      or results — by design). In-window run on the messy sample narrated
      fully through `byok:sandbase/anthropic/claude-haiku-5.5`: headline,
      `VERDICT — REPORTING NUMBERS TO A SPONSOR`, `FIX IN THIS ORDER`,
      `SINCE YOUR LAST CHECK` ("Same sheet — nothing moved."), cleaned
      copy. Two notes: (a) the first two in-window runs failed the
      reading contract under `byok:featherless/deepseek-ai/DeepSeek-V3-0324`
      — the app degraded honestly ("could not be checked"), so weak BYOK
      models produce the unnarrated path, not broken output; (b) BYOK
      config used: SandBase provider added at `/llm` (api.sandbase.ai/v1,
      OpenAI-compatible), "Apps & plugins use my API Key by default" on,
      Main Model = SandBase Haiku — revert both after review if unwanted.

**Resubmission cut, 2026-11-24:** `app.json` bumped to 0.1.2, `apps push`
staged the working draft (rev 3, 13 files, 116.6 KB), `apps cut 0.1.2`
froze it as `version_id=2903`. The new listing set is
`anna/listing/{home-520,home-390,run-520,result-messy-520,result-messy-390,result-stale-520}.png`;
all six now carry the verdict line and the model's fix order.
**Submitted 2026-11-24:** `apps submit-review` → `pending_review`,
under review: v0.1.2. Versions cut after this point are not part of this
round — re-run `submit-review` to re-pin.

### P1 — make the AI load-bearing

- [x] **Local repair**: `bundle/repair.js` produces a cleaned CSV and a
      change log in the window (dedupe, normalise emails, drop empty rows,
      trim). Rows still never leave. This answers "checks too limited"
      with row-level specificity.
- [x] **Structured plan**: the reading contract gains an optional
      `priority` list over the report's own check names, audited against
      them, so the model commits to an ordering instead of prose. Falls
      back to severity order when absent.
- [x] **Purpose-weighted verdict**: the contract gains an optional
      `verdict` — one line, the model's call for this purpose ("a list can
      be fine to email yet wrong to quote to a sponsor"). Audited like the
      headline: no invented figures, and it may not restate the score or
      the label. Rendered under the headline; the deterministic verdict
      stays as the unnarrated fallback and in the evidence.
- [x] **Compare to the last saved reading** (`bundle/compare.js`):
      `snapshotOf` keeps aggregates only (score, counts, check states,
      column names — no cell values); `diffSnapshots` returns null for a
      different sheet rather than a meaningless diff. The diff rides inside
      the model payload as `sinceLast`, so its numbers pass the figure
      audit and the model may say what moved. UI: a "Since your last check"
      strip; an identical sheet honestly reports "nothing moved".

### P2 — differentiation

- [ ] Reproducible receipt: export the score + checks as a fixed-format card
- [ ] One app through review first (Doorknock), then reuse the pattern

### Fixed on the way (2026-11-24)

- **Captures drifted from the recordings.** The sample sheets build their
  dates from `Date.now()` at module load, but the capture froze the clock
  *after* load, so a recording made days earlier no longer matched the
  report and the audit dropped every field (the stale shot rendered
  "the reading could not be checked"). `bundle/clock.js` now pins `Date`
  from `?clock=<ISO>` before the bundle loads; captures are reproducible on
  any day. `stale-handover-roast` was re-recorded with Reflection Beam, and
  both listing runs now narrate.
- **`Choose a file` was unstyled** — it had no rule in `app.css`. It is now a
  real 44px control like the rest.
- **Recordings re-made for the verdict contract.** Both captures were
  re-recorded on 24 Nov (Reflection Beam, `prompt-check.mjs --record`,
  narrated on the first call, 0 dropped) so the listing shots show the
  purpose `verdict` line and the model's `Fix in this order` plan — the
  evidence that the model decides, not just narrates. `app.json`
  description updated to cover the verdict + re-check loop and synced live.

### Verification, 2026-11-24

- `node --test test/repair.mjs test/reading.mjs test/recovery.mjs test/dither.mjs test/compare.mjs` — 57 pass
  (compare.mjs is new: snapshot hygiene, same/different-sheet diffs, directions)
- `node test/smoke.mjs` — 22 checks
- `npm run test:browser` — 28 checks (adds the verdict line and the
  since-last-check scenario: change on re-check, honest "nothing moved" on
  an identical sheet, diff numbers on the model wire). The agent-browser
  daemon dropped reads mid-suite twice (`os error 35`); re-running the
  affected cases passed — an infra flake, not a product failure.
- `anna-app validate --strict` — pass
- `node scripts/prompt-check.mjs --provider=reflection --record` — messy/sponsor/straight
  and stale/handover/roast both narrated on the first call, 0 dropped;
  recordings carry `verdict` + `priority`
- `node test/capture-listing.mjs` — regenerated; both runs `narrated=true`,
  verdict line + fix-order + cleaned copy visible at 520px and 390px
- `anna-app apps sync-meta` — description patched live (verdict + re-check)
- `node test/scorer.mjs` **cannot run in this checkout**: it imports
  `typescript`, and `node_modules` is not installed. Not caused by these
  changes; run it after `npm install` in `anna/`.

## Corrections to the first version of this file

- **The window runs to 31 March 2027**, not 30 November. Any calendar month
  inside it can qualify.
- **200 MAU pays $50 a month.** Tiers: 500+ $100 · 1,000+ $200 · 4,000+ $1,000
  · 10,000+ $2,500 · 20,000+ $5,000. Highest tier only.
- **One grant per builder per month** since 1 October, users deduplicated
  across the builder's apps. DataBard on Anna would add its distinct users to
  the same portfolio as Brume and Doorknock; it is not a separate grant.
- **The recommended slice would have been rejected.** The community health
  check was chosen because it is "self-contained, no LLM". That fails twice:
  the review requires an AI-native core ("superficial chatbot add-ons do not
  qualify" — Brume's second rejection), and a run with no `llm.complete` and
  no executa leaves nothing in the server log to count as a Qualified Run
  (forum topic 351: a `storage.set` alone does not count).

---

## The slice: a reading of a pasted CSV for a stated purpose

`src/lib/community-health.ts` stays the spine — pure, no imports; the bundle's
copy is generated from it and a test fails if they drift.

1. Paste or upload a CSV and say what the list is for: reporting to a
   sponsor, sending an email, inviting to an event, handing it over, or a
   general cleanup. Parsing and scoring happen in the window. **Rows never
   leave the iframe.**
2. One `llm.complete` receives the *report only* — scores, check states,
   column names and completeness, findings, and three numbers computed in
   code (unique members, contactable emails, empty-cell share). It writes
   what the person can truthfully say or do with the list for that purpose,
   what goes wrong if they use it as-is, and the order to fix things in.
   That is the part the deterministic report cannot do, and it is the
   server-observable step.
3. A deterministic audit checks every field before it is shown: every number
   must be in the report, every quoted name must be a real column or check,
   and the headline may not restate the score. A failing field is dropped;
   if the claim, the risk or every step fails twice, the report is shown
   with a line saying the reading could not be checked.

Why this and not the others:

| Candidate | Verdict |
|---|---|
| Community health check as shipped | Not AI-native, no qualifying step. Becomes the engine of the slice above |
| Roast my data (`/roast`) | Right voice, wrong weight: script + audio generation on our server is an external dependency the review penalises. Its tone becomes a toggle |
| Free schema health check | Needs a warehouse connection — a stranger cannot complete a run |
| Probe preview | Agent-economy niche; outbound checks from our server |

Paid x402 tools stay out: Anna users have accounts, not wallets.

## Rules carried over from Brume's review rounds

- **Bundle-only.** No executa means no four-platform binaries (first
  rejection) and no chat-tool sampling, which is off after install.
- **Chat opens the window and nothing else.** No tool takes CSV text or
  returns a verdict; tool arguments are model-written and unverifiable.
- **Member emails are personal data.** The model sees aggregates and column
  names only; `samples` in `ColumnReport` must be stripped from the payload.
  Say so on the screen, once.
- **A closed window loses nothing** — checkpoint the parsed report (not the
  rows) before the model call; resume at the reading. Second rejection.
- **Startup is time-boxed and ends in Retry**, never a spinner. Third rejection.
- **The model is the user's choice.** Strict parser, prompts checked against
  Gemini 3 Flash with our own key before any Anna quota is spent.
- `docs/DESIGN.md` mechanical rules apply to the bundle too (no emoji, no
  hardcoded hex); `score-tone.ts` thresholds (80/50) are the one mapping.

## Order and gate

Doorknock goes first (see `doorknock/docs/plan/anna-app-builder.md`): it is
AI-native with no rework and it proves the bundle-only path, the fake-host
test harness and the Cloud Agent checklist once. DataBard reuses all three.
Build this only after Doorknock has passed a review round — the developer
account's Anna quota is spent and each app needs its own fresh-install pass.

- [x] `anna/` bundle — 21 tests + 17 smoke checks, `anna-app validate
      --strict`, one run through the local dev harness
- [x] Browser QA suite, 22 checks (`npm run test:browser`): startup hangs,
      corrupt checkpoints, resume without re-scoring, no rows or sample
      values in the checkpoint or in any model request, quota error, three
      viewports, no non-local requests
- [x] Design pass in the product's dither register: canvas gauge and
      column meters ported from `dither-kit`, pixel icons for check states,
      Space Grotesk bundled, dark and light tokens mirrored from
      `globals.css`; browser QA is now 25 checks
- [x] Truncation: 4,096 tokens with thinking off, one retry at 12,000
- [x] Listing images in `anna/listing/`: real model output (Reflection Beam,
      16 Nov) replayed in a local host. Not captured inside Anna
- [x] Real-model check, 16 Nov (`anna/scripts/prompt-check.mjs`, Reflection
      Beam): 12 of 12 readings passed the audit across three samples, three
      purposes and both tones, with no field dropped; 8 of 12 on the first
      call. The token cap is 4,096 after the reasoning model needed it
- [ ] The same check on Gemini 3 Flash, Anna's default — its quota was
      exhausted on 16 Nov, so the default model is untested
- [x] Published and submitted for review alongside Doorknock, at the
      owner's direction (see Status)
- [ ] Fresh-install Cloud Agent pass once Anna quota is funded

Distribution is the part our numbers do not cover: `docs/GTM.md` measures
pageviews and shares, not sign-ins on another platform. The honest channel is
an "open in Anna" link on `/community` and `/roast` results, and the
audience is community leads with a member export — distinct from the other
two apps' users, which is what a portfolio needs.

## Historical submission, 2026-11-16

**Submitted for review.** App id 939, slug `databard`, review candidate
**v0.1.1** (`version_id=2400`). At submission the status was `pending_review`;
Anna has since rejected this candidate (see Current decision, 2026-11-21).
v0.1.0 was cut first to obtain the app id; v0.1.1 adds the id to the system
prompt addendum and is otherwise identical.

It was submitted without a fresh-install Cloud Agent pass (the developer
account's Anna quota is spent) and without listing images in the Developer
Console — the eight images in `anna/listing/` are ready to upload there. The
local work has since been committed and pushed. A version cut after this point
is not part of any review until `anna-app apps submit-review` is run again.

### v0.1.5 submitted for review, 2026-12-01

Release sequence completed: working draft pushed at revision 6, immutable v0.1.5 cut as `version_id 3112` (bundle 2876), metadata/screenshots synced, and `apps submit-review` succeeded. Server state after submission: `pending_review`, `review_candidate_version: 0.1.5`, latest version id 3112.

Fresh-install Cloud Agent pass used ego browser: uninstalled the old draft, installed immutable v0.1.5, opened the exact v0.1.5 window through `open_app_view`, ran the messy sample for Sponsor/Straight, closed mid-run, reopened, and resumed to a completed score-86 reading. The reading correctly separated 10 rows, 9 unique member candidates, and 8 distinct valid email contacts. Caveat: pre-review mention resolution did not resolve `#DataBard` unaided; supplying app id 939 was required. This is consistent with the earlier draft-install indexing caveat and should be re-verified once listed. Evidence notes/screenshots: `anna/evidence/v0.1.5-cloud-pass/`.


### v0.1.6 submitted hardening line, 2026-12-01

v0.1.6 was pushed at working-draft revision 7, cut as immutable `version_id 3116`, metadata/screenshots were synced, and `apps submit-review databard` re-pinned the review from v0.1.5 to v0.1.6. Server state after submission: `pending_review`, review candidate v0.1.6, latest version id 3116. The owner then sent the review-response email describing the fixes, verification evidence, cloud pass, mention-resolution caveat and share-upload platform question.

Implemented locally:

- first-class metric semantics (`bundle/metrics.js`): every sensitive count carries key, unit, explicit scope (`row`, `contact`, `candidate` or `cell`), exact definition and safe phrasing; compact metric entries plus keyed definitions ride in the model payload;
- deterministic Trusted counts UI and copy output, so exact row/contact/member-candidate meanings do not depend on model wording;
- `uniqueMemberCandidates` is now scorer-computed using row-oriented duplicate collapse, avoiding double subtraction when multiple email columns repeat;
- row-free apply receipts: start/final rows, category counts, exact decision metadata (including keep/both choices), whole-group removals and output CSV SHA-256, without member values;
- comparison UX hardening: prior nicknames are offered explicitly, match/new-baseline state is visible, and materially changed column shapes produce a caution;
- seeded property/fuzz coverage for identifier/date inference, contact-metric invariants, multi-email duplicate collapse, decision-impact prediction, conflict blocking and decision-order independence;
- release automation: `anna/scripts/release-gate.mjs` writes `anna/evidence/release-gate.json`; `anna/scripts/reviewer-rehearsal.mjs` validates the reviewer evidence pack as a checklist.

Evidence provenance is deliberately split: `anna/evidence/v0.1.5/` plus `anna/evidence/databard-anna-v0.1.5-evidence.zip` belong to the superseded v0.1.5 candidate; `anna/evidence/v0.1.6/` plus `anna/evidence/databard-anna-v0.1.6-evidence.zip` belong to the currently pinned v0.1.6 candidate.

Final local verification for v0.1.6: `npm run release-gate` passed end to end and wrote `anna/evidence/release-gate.json` — scorer drift, whitespace, root typecheck, strict manifest validation, 119/119 Anna unit/module tests plus 26/26 smoke checks, root unit tests, 33/33 browser QA checks, evidence generation and rehearsal validation. The v0.1.6 pack has 60 captured artifacts (59 hashed files plus the self-listing manifest), 51/51 rehearsal checks, and is packaged as `anna/evidence/databard-anna-v0.1.6-evidence.zip`. The pack remains local reviewer-rehearsal evidence. A post-submit Cloud Agent pass against immutable `version_id 3116` is now recorded in `anna/evidence/v0.1.6-cloud-pass/`: core pass, with the repeated pre-review `#DataBard` mention-resolution caveat and the row-free resume boundary documented.
