#!/usr/bin/env tsx
/**
 * Measure the first Probe Receipt candidates and write canonical evidence JSON.
 * No payments are enabled: this is a free measurement pass.
 *
 * Multi-sample (default 5 rounds): each candidate is probed once per round,
 * the median-latency sample becomes the representative result, and the evidence
 * carries every sample. Scores are therefore median-based rather than
 * single-shot — the anchoring prerequisite from the Nov 29 critique round.
 *
 * Usage:
 *   tsx scripts/probe-receipt-measure.mts [outDir] [evidenceBaseUrl] [samples]
 */
import fs from "node:fs";
import path from "node:path";
import type { ProbeResult } from "../src/lib/probe-runner";
import { probeReceiptEndpoint, resolveReceiptTarget } from "../src/lib/probe-receipt-transport";
import { scoreProbe } from "../src/lib/probe-scorer";
import {
  buildProbeReceiptEvidence,
  createProbeReceiptArtifact,
} from "../src/lib/probe-receipt";

export const AGENT_ID_RECEIPT_CANDIDATES: { name: string; endpoint: string }[] = [
  {
    name: "Reckon MCP",
    endpoint: "https://reckon.markets/api/mcp",
  },
  {
    name: "MintBeacon MCP",
    endpoint: "https://mintbeacon-mcp.wisp.uno/mcp",
  },
  {
    name: "Pokter MCP",
    endpoint: "https://pokter.xyz/api/mcp",
  },
];

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

// Optional JSON override measuring other endpoints through the identical pipeline,
// e.g. PROBE_MEASURE_CANDIDATES_JSON='[{"name":"X MCP","endpoint":"https://x/mcp"}]'
const candidates: { name: string; endpoint: string }[] = (() => {
  if (!process.env.PROBE_MEASURE_CANDIDATES_JSON) return AGENT_ID_RECEIPT_CANDIDATES;
  const parsed: unknown = JSON.parse(process.env.PROBE_MEASURE_CANDIDATES_JSON);
  if (!Array.isArray(parsed) || !parsed.length) throw new Error("Receipt measurement requires a nonempty candidate array");
  return parsed.map((entry: unknown) => {
    if (!entry || typeof entry !== "object" || !("name" in entry) || typeof entry.name !== "string" || !entry.name.trim() || !("endpoint" in entry) || typeof entry.endpoint !== "string") throw new Error("Receipt measurement candidate requires a name and endpoint");
    return { name: entry.name, endpoint: entry.endpoint };
  });
})();

const targets = await Promise.all(candidates.map(async ({ name, endpoint }) => ({ name, target: await resolveReceiptTarget(endpoint) })));

const outDir = path.resolve(process.argv[2] || "data/probe-receipts");
const evidenceBaseUrl = (
  process.argv[3] ||
  process.env.PROBE_RECEIPT_EVIDENCE_BASE_URL ||
  "https://databard.persidian.com/probe/receipts"
).replace(/\/$/, "");

fs.mkdirSync(outDir, { recursive: true });

const measuredAt = new Date().toISOString();
const SAMPLE_ROUNDS = Math.max(1, parseInt(process.argv[4] || "5", 10) || 5);

// Round-robin sampling: one probe per candidate per round, so samples of the
// same service are spread over minutes rather than burst back-to-back.
const samplesByCandidate = new Map<string, ProbeResult[]>();
for (let round = 0; round < SAMPLE_ROUNDS; round++) {
  if (round > 0) await new Promise((resolve) => setTimeout(resolve, 20_000));
  const roundResults: ProbeResult[] = [];
  for (let index = 0; index < targets.length; index += 2) {
    roundResults.push(...await Promise.all(
      targets.slice(index, index + 2).map(({ target, name }) => probeReceiptEndpoint(target, name, "databard-probe-tools-list")),
    ));
  }
  for (const r of roundResults) {
    const key = r.candidate.endpoint;
    if (!samplesByCandidate.has(key)) samplesByCandidate.set(key, []);
    samplesByCandidate.get(key)!.push(r);
  }
  console.error(`round ${round + 1}/${SAMPLE_ROUNDS} complete`);
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const results: ProbeResult[] = [];
const samplesByEndpoint = new Map<string, { latencyMs: number; statusCode: number | null; reachable: boolean; error?: string }[]>();
for (const [endpoint, samples] of samplesByCandidate) {
  // Representative = the successful sample closest to the median latency, so
  // the metrics are real and the latency is genuinely the median.
  const successful = samples.filter((s) => s.metrics.reachable);
  const pool = successful.length > 0 ? successful : samples;
  const med = median(pool.map((s) => s.metrics.latencyMs));
  const representative = pool.reduce((best, s) =>
    Math.abs(s.metrics.latencyMs - med) < Math.abs(best.metrics.latencyMs - med) ? s : best,
  );
  results.push(representative);
  samplesByEndpoint.set(endpoint, samples.map((s) => ({
    latencyMs: s.metrics.latencyMs,
    statusCode: s.statusCode ?? null,
    reachable: s.metrics.reachable,
    ...(s.error ? { error: s.error } : {}),
  })));
}

const manifest = [];
for (const result of results) {
  const score = scoreProbe(result.metrics);
  const evidence = buildProbeReceiptEvidence(result, score, {
    measuredAt,
    paymentsAllowed: false,
    runner: "databard-receipt-transport",
    samples: samplesByEndpoint.get(result.candidate.endpoint),
  });
  // The filename is hash-bearing, but the hash is computed over the canonical
  // evidence only — never over the URL at which the evidence is hosted.
  const provisional = createProbeReceiptArtifact(evidence, "https://evidence.invalid/pending.json");
  const filename = `${slugify(result.candidate.name)}-${provisional.contentHash.slice(2, 12)}.json`;
  const evidenceUri = `${evidenceBaseUrl}/${filename}`;
  const artifact = createProbeReceiptArtifact(evidence, evidenceUri);
  const filePath = path.join(outDir, filename);
  fs.writeFileSync(filePath, artifact.canonicalJson);

  manifest.push({
    service: result.candidate.name,
    evidenceFile: path.relative(process.cwd(), filePath),
    evidenceUri,
    contentHash: artifact.contentHash,
    evidenceHash: artifact.evidenceHash,
    subjectUri: evidence.subject.uri,
    subjectHash: artifact.contractInput.subjectHash,
    score: artifact.contractInput.score,
    status: artifact.contractInput.status,
    statusLabel: evidence.assessment.status,
    checkedAt: artifact.contractInput.checkedAt,
    httpStatus: result.statusCode,
    latencyMs: result.metrics.latencyMs,
    error: result.error,
  });
}

const manifestPath = path.join(outDir, "manifest.json");
fs.writeFileSync(manifestPath, JSON.stringify({ generatedAt: measuredAt, receipts: manifest }, null, 2) + "\n");
console.log(JSON.stringify({ manifestPath, receipts: manifest }, null, 2));
