# Hackathon log

- **Project:** DataBard
- **Event:** Build Break
- **What it does:** Turns public data into public accounting — dated, receipted reports people share, plus agent-callable A2MCP tools with x402 payment.
- **Live app:** https://databard.persidian.com
- **Repo:** https://github.com/thisyearnofear/databard
- **Frontend:** Other (Next.js standalone on PM2)
- **Convex deployment:** https://earnest-snail-607.convex.cloud (dev)
- **Components:** none
- **Partner stack:** convex, sentry
- **Convex features:** schema, tables, indexes, queries, mutations, HTTP actions
- **Auth:** none
- **AI models:** venice-uncensored, openai/gpt-oss-20b (NVIDIA NIM), claude-opus-4-7; Beam-1.0-501B-A23B via Reflection/OpenRouter/HF (opt-in); ElevenLabs TTS
- **Started:** 2026-04-17T12:48:04Z
- **Last updated:** 2026-12-16T01:05:00Z

## Partner evidence

- **Convex:** `findings` registry schema + indexes, public list/get queries, secret-guarded ingest/remove mutations, public `/registry/findings` HTTP action; Next.js reads via plain HTTP `/api/query` calls with file-store fallback, live in production (`convex/schema.ts`, `convex/findings.ts`, `convex/http.ts`, `src/lib/convex-registry.ts`)
- **Sentry:** error monitoring wired into the Next.js app; active only when `NEXT_PUBLIC_SENTRY_DSN` is set (`sentry.client.config.ts`, `sentry.server.config.ts`, `next.config.mjs`, `package.json`)

## Log

### before Build Break
DataBard began as an AI data analyst: connect a source (dbt, catalogs, Dune,
subgraphs, DataHub, Monid), get a two-voice audio briefing. It grew viral
share surfaces (/roast, /league, score cards), Solana/verify demo work, and
then pivoted to public accounting — /earn editions, the Probe
service-quality oracle, and A2MCP tools (health-check free, briefing $1 x402,
probe $0.25) listed on OKX.AI. Most recent pre-event work: evidence
instrument primitives and Phase 11 edition outreach prep.

### 2026-12-15 - working tree
Created the Convex project `databard` (cloud dev deployment) and built the
first registry surface: an insert-only `findings` table for published,
dated, receipted artifacts, with public list/get queries, INGEST_SECRET-guarded
ingest/remove mutations, and a public `GET /registry/findings` HTTP action.
Probe verdict publishes now dual-write into the registry with a canonical
SHA-256 receipt hash, and `/probe/verdicts` reads from Convex when it has
rows, falling back to the file store (`convex/`, `src/lib/convex-registry.ts`,
`src/app/api/probe/verdicts/refresh/route.ts`,
`src/app/probe/verdicts/page.tsx`). Convex features: schema, tables, indexes,
queries, mutations, HTTP actions.

### 2026-12-15 - working tree
Registry went live in production: `NEXT_PUBLIC_CONVEX_URL` + `INGEST_SECRET`
set in the prod env, standalone deploy shipped (Convex client calls use the
plain HTTP API — the `convex` package stays a devDependency to protect the
bundle-size guard), and all 11 published probe verdicts were backfilled into
the registry. `/probe/verdicts` now serves the Convex record; the public
`GET /registry/findings` HTTP action answers agent reads.

### 2026-12-16 - working tree
Made the registry visible in-product: every published verdict card now shows
its registry receipt hash with copy + a machine-readable record link, and a
new `/registry` page lists all findings on record (kind, subject, date,
receipt) served from Convex (`src/components/registry/FindingReceipt.tsx`,
`src/app/registry/page.tsx`, `src/app/probe/verdicts/page.tsx`). The public
HTTP action gained a `?slug=` filter so each finding has a single-record JSON
URL (`convex/http.ts`).

### 2026-12-16 - working tree
Extended the registry to two more kinds. `publishEdition` now dual-writes
each published Earn edition with its evidence-receipt payload hash as the
registry receipt (`src/lib/editions.ts` — `editionRegistryEntry` shared with
the sync script). Agent ID probe receipts have no in-app publish event, so
`scripts/sync-registry.mts` syncs them (plus editions for backfill) from the
verified public artifacts; all 4 registry-candidate receipts are now in
Convex and render on `/registry`. Convex HTTP client calls got an 8s timeout
so a slow deployment can't stall a publish path (`src/lib/convex-registry.ts`).
