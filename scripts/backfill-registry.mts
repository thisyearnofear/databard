#!/usr/bin/env tsx
/**
 * Backfill the Convex public registry from the file store
 * (docs/CONVEX_REGISTRY.md). Currently covers published Probe verdicts —
 * the same shape the /api/probe/verdicts/refresh dual-write produces.
 *
 * Dry-run by default; pass --apply to write. Idempotent: ingest patches
 * existing (kind, slug) rows, so re-runs are safe.
 *
 * Env (falls back to parsing .env.local):
 *   NEXT_PUBLIC_CONVEX_URL — Convex deployment URL
 *   INGEST_SECRET           — must match the deployment's INGEST_SECRET
 *   DATABARD_DATA_DIR       — where probe-verdicts.json lives (defaults ./data)
 *
 * Usage:
 *   tsx scripts/backfill-registry.mts            # dry run
 *   tsx scripts/backfill-registry.mts --apply    # write to Convex
 */
import fs from "node:fs";
import path from "node:path";
import { getDataPath } from "../src/lib/data-dir";
import { hashEvidence } from "../src/lib/evidence-receipt";
import { isVerdict, type PublishedVerdict } from "../src/lib/probe-verdicts";
import { DEFAULT_CANDIDATES } from "../src/lib/probe-runner";

function loadEnvFile(file: string) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf-8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}

async function ingest(
  base: string,
  ingestKey: string,
  args: Record<string, unknown>,
): Promise<void> {
  const res = await fetch(`${base}/api/mutation`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path: "findings:ingest", args: { ingestKey, ...args }, format: "json" }),
  });
  const body = (await res.json().catch(() => ({}))) as { status?: string; errorMessage?: string };
  if (!res.ok || body.status !== "success") {
    throw new Error(body.errorMessage ?? `HTTP ${res.status}`);
  }
}

async function main() {
  const apply = process.argv.includes("--apply");
  loadEnvFile(path.join(process.cwd(), ".env.local"));

  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL?.replace(/\/$/, "");
  const ingestKey = process.env.INGEST_SECRET;
  if (!convexUrl || !ingestKey) {
    console.error("Missing NEXT_PUBLIC_CONVEX_URL or INGEST_SECRET (env or .env.local)");
    process.exit(1);
  }

  const file = getDataPath("probe-verdicts.json");
  if (!fs.existsSync(file)) {
    console.error(`No verdicts file at ${file}`);
    process.exit(1);
  }
  const parsed = JSON.parse(fs.readFileSync(file, "utf-8"));
  const verdicts: PublishedVerdict[] = (Array.isArray(parsed) ? parsed : []).filter(isVerdict);
  console.log(`${verdicts.length} verdicts in ${file}${apply ? "" : " (dry run — pass --apply to write)"}`);

  const candidateEndpoints = DEFAULT_CANDIDATES.map((c) => c.endpoint);
  let ok = 0;
  let failed = 0;

  for (const v of verdicts) {
    const args = {
      kind: "verdict" as const,
      slug: v.id,
      subject: "agent-services",
      title: `Probe verdict ${v.id}: ${v.topPick ?? "no top pick"}`,
      computedAt: Date.parse(v.generatedAt),
      publishedAt: Date.now(),
      receiptHash: hashEvidence(v),
      sourceHash: hashEvidence({ question: v.question, candidates: candidateEndpoints }),
      payload: v,
      meta: {
        candidates: v.candidates,
        topPick: v.topPick,
        reachable: v.ranked.filter((r) => r.reachable).length,
      },
    };
    if (!apply) {
      console.log(`  would ingest ${v.id} (${v.generatedAt})`);
      ok++;
      continue;
    }
    try {
      await ingest(convexUrl, ingestKey, args);
      console.log(`  ingested ${v.id}`);
      ok++;
    } catch (e) {
      console.error(`  FAILED ${v.id}: ${e instanceof Error ? e.message : e}`);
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
