# Build Break (buildbreak.sh) — opportunity note

> Decision record written 2026-12-15, revised same day after reading the
> official event reference (`/llms-full.txt`) and the Build Break agent skill.
> Event runs 2026-12-14 → 2027-01-15. Week 1 is open now.

## Event facts (verified against llms-full.txt, 2026-12-15)

- Five-week virtual build event run by Convex with 13 partners (Convex,
  WorkOS, Firecrawl, Daytona, Treg, Photon, Composio, Mastra, AssemblyAI,
  Revyl, Supermemory, Entire, Sentry). $18k+ total prizes; a new prize unlocks
  each Monday. One prize per *project* (not per person); a weekly winner can
  also take the grand prize. Winners announced Friday 2027-01-22.
- Rules: build with the Convex + partner stack. Submit a live URL + public
  GitHub repo via buildbreak.sh sign-in. One submission per person/team per
  week; **the same app may be re-entered in later weeks** and edited until
  that week closes. Teams max 2. 18+. Employees of Convex/partners and
  immediate family excluded; not open in Quebec or OFAC-restricted regions.
- Weeks unlock Monday 9:00 AM PT. Weeks 1–4 close Sunday 11:59 PM PT. Week 5
  final deadline Friday 2027-01-15 5:00 PM PT (the llms-full.txt header shows
  23:59:59-08:00 — treat 5 PM PT as the safe deadline and submit early).
- Judging: judges *and their agents* read each repo plus a public,
  evidence-based `hackathon.md` build log at the project root to confirm the
  app really uses the partner stack. An official skill
  (`waynesutton/buildbreak`, `skills/buildbreak/`) generates/maintains that
  log — install it into `.agents/skills/buildbreak/` if we enter.
- Partners are judged individually (each has a named judge), so partner
  diversity across submissions may matter as much as Convex itself.

## Fit for DataBard — honest read

**Medium-low as a product bet, medium as a distribution bet.** This is not a
roadmap item; it is a timeboxed visibility/validation experiment like the
Binance Agent ID hackathon was. It earns its slot only if it serves the
mission (verifiable public accounting + agent-callable tools) rather than
forking it.

What works in our favour:

- We already satisfy the hard requirements: live URL
  (`https://databard.persidian.com`), public repo
  (`thisyearnofear/databard`), agent-product theme, real integrations to
  show. Re-entry in later weeks means we can enter cheaply early and improve
  the same app weekly — the format rewards iteration, not a fresh build.
- Several partners map to genuine product needs, not bolt-ons:
  - **Composio** — connector surface for data sources; directly relevant to
    Phase 12 (bring-your-own-dataset unlock).
  - **Mastra** — agent framework; plausible host for the synthesis layer.
  - **Sentry** — error monitoring for the PM2 deployment (real gap today).
  - **Firecrawl** — documentation/catalogue crawling for the Probe pipeline.
  - **AssemblyAI** — adjacent to the existing audio briefings.
- A Convex foothold is not wasted work *if* scoped to a surface that needs a
  real backend anyway. Our file-store (`DATABARD_DATA_DIR` on PM2) is the
  known scaling ceiling for the events ledger, editions store, and league
  state. Convex is TypeScript-native — the cheapest real backend we could
  adopt, and `@convex-dev/*` components exist for WorkOS, Mastra, etc.

What works against us:

- **Convex is effectively mandatory.** The Convex judge verifies the app
  actually runs on it. Our store layer (`src/lib/store.ts` and friends) is
  file-based across many surfaces — a full port is weeks, not days, and a
  half-migrated product violates "two doors, one engine" (PLAN.md principle).
- **Opportunity cost is real.** Phase 11 (prove the edition loop) is the plan
  of record and still has zero proven edition sales. Every day on Convex
  plumbing is a day not spent on the loop that is the actual business.
- **Mission-creep risk.** A hackathon-scoped feature that doesn't ship to
  prod is consulting, not product. Anything we build for Build Break must be
  a surface we intended to build anyway.
- Prize EV is modest ($18k across all weeks/partners, split many ways) and
  "one prize per project" caps upside; the real prize is distribution to
  partner communities and the judges.

## Recommendation — scoped entry, gated

Enter **only** with a surface that is mission-aligned and independently
worth building. Best candidate: a **Convex-backed public registry of
verifiable findings** — published editions, probe verdicts, league
accounting — exposed as public queries the site (and later agents) can read.
This is literally Phase 10 ("Public Record Identity") and it gives Convex a
job the file store does badly: indexed public reads over shared state.
Full schema, read/write paths, and phasing: [`CONVEX_REGISTRY.md`](CONVEX_REGISTRY.md).
Secondary candidate: events ledger + `/admin/funnel` on Convex.

Explicitly *not* candidates: migrating the wizard/episode store, audio
pipeline, or payments — none justify a port inside the event window.

## Partner integration plan — mission-aligned only

Rule: a partner enters `hackathon.md` only when the repo proves **real,
shipped use** — never a checkbox integration built for the event. Each entry
below names the product work that would justify it; anything not on this
list stays out until the underlying work exists anyway.

**In scope now**

- **Convex** (host) — the registry is the foothold. Deepen only where it is
  also product work: reactive `useQuery` reads on `/registry` (live-updating
  public record), a Convex action that re-verifies receipt hashes server-side
  (agents shouldn't have to trust our origin to check a finding), and
  crons/internal functions only if they produce real registry artifacts
  (e.g. `league_snapshot` rows). No migrations, no Convex-only gimmicks.
- **Sentry** — activate for real: create the project, set
  `NEXT_PUBLIC_SENTRY_DSN` in prod + local env, confirm events flow. Error
  monitoring on the PM2 deployment is a genuine ops gap; this is the only
  partner add that is pure upside with near-zero build cost. Until the DSN
  is live the stack claim stays honest-but-inactive.

**Aligned, gated on real work starting**

- **Firecrawl** — Probe pipeline: fetching JS-rendered docs/marketing pages
  for candidate A2MCP services is a real coverage gap today. Adopt only if
  it measurably improves probe inputs; otherwise skip.
- **Composio** — Phase 12 connector surface (bring-your-own-dataset). Adopt
  when that phase starts, not before.
- **Supermemory** — only if/when a cross-session agent-memory layer is
  actually planned; the registry is stateless public record, not memory.

**Explicitly out (no mission mapping today)**

- **WorkOS** — our email-code auth works; a migration for points is a
  bolt-on.
- **Mastra** — the Venice → NIM → Anthropic provider chain works; adopting
  an agent framework inside the event window is framework tourism.
- **AssemblyAI** — briefings use ElevenLabs TTS; no STR need exists.
- **Daytona, Treg, Photon, Revyl, Entire, Instabox, Hedra** — no current
  product surface maps to them. Revisit only if a real need appears.

Decision gates (mirroring the Binance Agent ID discipline in PLAN.md):

0. **Status 2026-12-15 (later):** all gate-1 prerequisites now live in
   **production** — spec (`CONVEX_REGISTRY.md`), Convex project `databard`
   (dev deployment `earnest-snail-607`), `findings` schema + queries/
   mutations + public HTTP route, verdicts dual-write, Convex-first read,
   prod env set, all 11 published verdicts backfilled, deployed to
   databard.persidian.com. `hackathon.md` committed at repo root;
   buildbreak skill installed. Two build fixes along the way: Convex calls
   use the plain HTTP API (client package would have blown the bundle
   guard), and `assets/` source WAVs are excluded from standalone tracing.
   Week 1 submission is now *possible* — remaining question is whether the
   surface is worth a weekly slot yet.
0b. **Status 2026-12-16:** gate 2 effectively passed early — the registry
   read-path is live in prod with **16 findings** (12 probe verdicts + 4
   agent-id receipts), a public `/registry` index, per-finding receipt seals
   on `/probe/verdicts`, single-record JSON via `?slug=`, and dual-writes for
   verdicts + editions (`publishEdition`). `league_snapshot`/`report` kinds
   remain. Partner stack on record: `convex, sentry` — Sentry is wired but
   **inactive** (no DSN set anywhere); activating it is the cheapest real
   partner upgrade. Week 1 submission still pending (deadline Sun Dec 20,
   11:59 PM PT; editable until close).
1. **By Sun 2026-12-20 (Week 1 close):** no-go unless a scoped Convex surface
   is already specced *and* a Convex dev deployment exists. Week 1 is very
   likely a write-off — that's acceptable; re-entry is allowed.
2. **By Sun 2026-12-27 (Week 2 close):** go only if the registry read-path
   (schema + public queries + one surface consuming it) is live on a Convex
   deployment and Phase 11 outreach/interviews are not being displaced.
   First realistic submission window: **Week 2 or Week 3**.
3. **Weekly thereafter:** submit the same app each week with the
   `hackathon.md` log updated via the official skill; add partners only when
   the repo proves real use (Sentry first — cheapest genuine add; Composio
   when Phase 12 work starts).
4. **Kill criteria:** if by 2027-01-03 the Convex surface still isn't
   serving production reads, stop hackathon work entirely — do not keep
   paying the port tax for prize EV.

## If we enter: mechanics checklist

- Install the Build Break skill → `.agents/skills/buildbreak/` (three
  markdown files, no scripts) and keep `hackathon.md` at repo root current.
  Commit it — judges' agents read the public repo.
- Sign in on buildbreak.sh; submit live URL + repo each week before Sunday
  11:59 PM PT (Week 5: Fri Jan 15, 5 PM PT — submit early regardless).
- Working tree note: `anna/` subtree was dirty at review time; commit or
  stash before any submission-adjacent work so the public repo is clean.
- Eligibility check: builder is 18+, not a Convex/partner employee, in an
  eligible region.
