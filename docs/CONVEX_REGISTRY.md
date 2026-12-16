# Convex Registry — scoped Build Break surface spec

> Written 2026-12-15 alongside `BUILD_BREAK.md`. **Status: v1 live in prod
> 2026-12-16** — `convex/` schema + queries/mutations + HTTP route,
> `src/lib/convex-registry.ts` client, verdict + edition dual-writes,
> `/probe/verdicts` Convex-first read, a `/registry` index page, and per-row
> receipt seals are deployed on `databard.persidian.com`. Registry contents:
> 12 probe verdicts + 4 agent-id receipts (editions: none published yet —
> first real publish dual-writes automatically). Scripts:
> `scripts/backfill-registry.mts` (verdicts), `scripts/sync-registry.mts`
> (editions + agent-id receipts, `--only=` filter). The go/no-go gates live
> in `BUILD_BREAK.md`.

## What it is

A **Convex-backed public registry of verifiable findings** — the read side of
Phase 10 ("Public Record Identity"). Every published, dated, receipted
artifact DataBard produces gets an indexed public row agents and pages can
query. Convex is the registry; the file store stays the compute/write path.

This is deliberately *not* a store migration. Sessions, shares, wizard
episodes, payments, and the events ledger stay file/Postgres-backed. The
registry holds only **published public artifacts** — data that is already
meant to be read by strangers.

## Why this surface qualifies

- **Mission-aligned**: it is literally the product thesis — "a registry of
  verifiable findings." If we would build it anyway, the hackathon is free
  distribution on top.
- **Convex earns its place**: indexed public reads, reactive `useQuery`, HTTP
  actions for ingest, crons for sync — things the JSON-file store does badly.
- **Honest dual-write**: published artifacts are immutable (editions pin
  snapshots; verdicts are dated). Convex is a *read replica* of the public
  record, not a second authority — divergence is detectable via the evidence
  receipt hash that already exists per artifact.
- **Agent door preserved**: a Convex HTTP action can serve the same registry
  JSON our A2MCP tools would, keeping "two doors, one engine."

## Current storage reality (evidence, 2026-12-15)

- `src/lib/store.ts` — file-backed namespaced store in `DATABARD_DATA_DIR`
  (sessions, shares, edition intents/published editions, snapshots, pro
  accounts, feed). Synchronous API used everywhere.
- `src/lib/db/` + `src/lib/db-store.ts` — dormant optional Postgres mirror
  (`DATABASE_URL`-gated) for the same namespaces.
- Dedicated JSON files via `getDataPath`: `probe-verdicts.json`,
  `events.json`, `pageviews.json`.
- Static public receipts: `public/probe/receipts/manifest.json`.
- Writers of public artifacts: edition publish flow (`src/lib/editions.ts`),
  weekly probe-verdicts cron, Agent ID receipt pipeline.

## Proposed schema (first cut)

Implemented as `convex/schema.ts` — one table, insert-only:

```ts
// convex/schema.ts (sketch)
findings: defineTable({
  kind: v.union(
    v.literal("edition"),      // commissioned/published edition
    v.literal("verdict"),      // weekly probe verdict
    v.literal("agent_id_receipt"),
    v.literal("league_snapshot"),
    v.literal("report"),       // free preview / showcase report
  ),
  slug: v.string(),            // permalink id, unique per kind
  subject: v.string(),         // what it accounts for (e.g. "superteam-earn-uk")
  title: v.string(),
  computedAt: v.number(),      // when the engine computed it
  publishedAt: v.number(),
  receiptHash: v.string(),     // SHA-256 evidence receipt — the integrity anchor
  sourceHash: v.string(),      // hash of canonical input payload
  payload: v.any(),            // canonical computation payload (what /verify checks)
  attribution: v.optional(v.string()), // "commissioned by X" / sponsor slot
  meta: v.optional(v.any()),   // kind-specific display fields
})
  .index("by_kind", ["kind"])
  .index("by_subject", ["subject"])
  .index("by_published", ["publishedAt"])
```

Deliberately one table: the registry is a *record*, not a workflow engine.
Per-kind detail lives in `payload`/`meta`; pages render from the same
canonical payload the receipt covers, so Convex can't drift from what
`/verify` proves.

## Read path

- **Pages**: Next.js server components / route handlers call Convex via
  `ConvexHttpClient` (server-side query) — no client-side Convex React
  dependency required for v1. `/probe/verdicts`, `/earn` index, and a future
  `/registry` browse page read from it.
- **Agents**: a Convex HTTP action (`convex/http.ts`) exposes
  `GET /registry/findings?kind=&subject=` returning the same JSON — mirrors
  what an A2MCP tool would return, without forking the computation.
- **Fallback**: if `NEXT_PUBLIC_CONVEX_URL` is unset, pages fall back to the
  existing file-store reads — Convex is additive, deployable dark.

## Write path (pick one at build time)

1. **Dual-write at publish** (preferred): the edition-publish route and the
   probe-verdicts cron also insert into Convex after the file write
   succeeds. Smallest change, no new infra, file store remains authority.
2. **Convex HTTP ingest endpoint**: prod calls `POST /ingest` with the
   canonical payload + receipt hash; Convex validates hash shape and inserts.
   Better when multiple writers exist; adds an auth story (shared secret).
3. **Scheduled sync**: Convex cron pulls — rejected, prod file store isn't
   network-reachable. Listed for completeness.

## Phasing vs. the gates

- **Week 2 target (gate 2)**: schema + ingest for **probe verdicts only**
  (already a single JSON file written by a cron — cleanest first artifact) +
  one public surface reading it (`/probe/verdicts` or `/registry`). Proves
  the read path end-to-end.
- **Week 3–4**: editions dual-write shipped (`publishEdition` →
  `editionRegistryEntry`); agent-id receipts synced via
  `scripts/sync-registry.mts` (no in-app publish event — receipts arrive via
  scripts + the public manifest). Remaining kinds: `league_snapshot`,
  `report`.
- **Week 5**: agent-callable registry HTTP action; Sentry already evidenced,
  add partners only where the repo proves real use.

## Non-goals (tripwires)

- No migration of sessions, shares, wizard episodes, payments, events ledger.
- No LLM calls inside Convex for v1 — computation stays in existing libs;
  Convex stores results, never re-computes them.
- No Convex-only features that don't ship to prod — anything built for the
  hackathon must be a surface we intended anyway (BUILD_BREAK.md rule).
- File store stays authoritative for private/user state; Convex holds the
  *public record* only.

## Open questions for the go/no-go review

1. Does prod PM2 env get `NEXT_PUBLIC_CONVEX_URL` + a deploy key, or does the
   registry run on a separate Convex deployment the site reads publicly?
   (Public reads need no secret; writes do.)
2. Is `payload` small enough to store whole, or do large edition payloads
   need Convex file storage / stay file-backed with Convex holding the index?
3. Who owns divergence: if file store and Convex disagree, which does
   `/verify` trust? (Answer should be: the receipt hash — Convex is a cache
   of the record, not the record.)
