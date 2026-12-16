#!/usr/bin/env tsx
/**
 * Sync the remaining registry kinds into Convex (docs/CONVEX_REGISTRY.md):
 * published Earn editions (file store) and Agent ID probe receipts
 * (public/probe/receipts manifest + request-loop evidence dir).
 *
 * Verdicts have scripts/backfill-registry.mts; new publishes dual-write
 * automatically — this script exists for kinds with no publish event in the
 * app or for rows published before the dual-write shipped.
 *
 * Dry-run by default; pass --apply to write. Idempotent: ingest patches
 * existing (kind, slug) rows, so re-runs are safe.
 *
 * Env (falls back to parsing .env.local):
 *   NEXT_PUBLIC_CONVEX_URL — Convex deployment URL
 *   INGEST_SECRET           — must match the deployment's INGEST_SECRET
 *   DATABARD_DATA_DIR       — store + request-evidence dir (prod: /opt/databard/data)
 *
 * Usage (from repo root):
 *   tsx scripts/sync-registry.mts            # dry run
 *   tsx scripts/sync-registry.mts --apply    # write to Convex
 *   tsx scripts/sync-registry.mts --apply --only agent-id   # one kind only
 *   DATABARD_DATA_DIR=/opt/databard/data tsx scripts/sync-registry.mts --apply
 *
 * WARNING: the editions sync reads whatever store DATABARD_DATA_DIR (or the
 * dev .databard fallback) contains — unit tests publish fixture editions
 * into the dev store, so only run editions against a real deployment's data
 * dir, or use --only agent-id.
 */
import path from "node:path";
import fs from "node:fs";
import { ingestFinding, type IngestFindingInput } from "../src/lib/convex-registry";

function loadEnvFile(file: string) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf-8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}

async function main() {
  const apply = process.argv.includes("--apply");
  const onlyIdx = process.argv.findIndex((a) => a === "--only" || a.startsWith("--only="));
  const only = onlyIdx === -1
    ? undefined
    : process.argv[onlyIdx].includes("=")
      ? process.argv[onlyIdx].split("=")[1]
      : process.argv[onlyIdx + 1];
  const want = (kind: "editions" | "agent-id") => !only || only === kind;
  loadEnvFile(path.join(process.cwd(), ".env.local"));

  if (!process.env.NEXT_PUBLIC_CONVEX_URL || !process.env.INGEST_SECRET) {
    console.error("Missing NEXT_PUBLIC_CONVEX_URL or INGEST_SECRET (env or .env.local)");
    process.exit(1);
  }

  const rows: { label: string; args: IngestFindingInput }[] = [];

  // Editions — dynamic import so store.ts picks up DATABARD_DATA_DIR first.
  if (want("editions")) try {
    const { listPublished, editionRegistryEntry } = await import("../src/lib/editions");
    for (const p of listPublished()) {
      rows.push({ label: `edition ${p.slug}`, args: editionRegistryEntry(p) });
    }
  } catch (e) {
    console.error(`editions skipped: ${e instanceof Error ? e.message : e}`);
  }

  // Agent ID receipts — public artifacts, verified hashes only.
  if (want("agent-id")) try {
    const { getAgentIdReceipts } = await import("../src/lib/agent-id-receipts");
    for (const r of await getAgentIdReceipts()) {
      rows.push({
        label: `agent_id_receipt ${r.slug}`,
        args: {
          kind: "agent_id_receipt",
          slug: r.slug,
          subject: r.service,
          title: `Agent ID receipt: ${r.service}`,
          computedAt: r.checkedAt * 1000,
          publishedAt: Date.now(),
          receiptHash: r.contentHash,
          sourceHash: r.evidenceHash,
          payload: r,
          meta: {
            score: r.score,
            status: r.status,
            hashVerified: r.hashVerified,
            evidenceUri: r.evidenceUri,
          },
        },
      });
    }
  } catch (e) {
    console.error(`agent-id receipts skipped: ${e instanceof Error ? e.message : e}`);
  }

  console.log(`${rows.length} findings${apply ? "" : " (dry run — pass --apply to write)"}`);
  let ok = 0;
  let failed = 0;
  for (const { label, args } of rows) {
    if (!apply) {
      console.log(`  would ingest ${label}`);
      ok++;
      continue;
    }
    try {
      const wrote = await ingestFinding(args);
      if (!wrote) throw new Error("ingestFinding returned false (unconfigured?)");
      console.log(`  ingested ${label}`);
      ok++;
    } catch (e) {
      console.error(`  FAILED ${label}: ${e instanceof Error ? e.message : e}`);
      failed++;
    }
  }
  console.log(`done: ${ok} ok, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
