// Summarise prompt-check real-model matrix JSON into reviewer-facing evidence.
// Usage: node scripts/summarize-real-model-matrix.mjs <matrix.json> <out-dir>

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [input, outDir] = process.argv.slice(2);
if (!input || !outDir) {
  console.error("usage: node scripts/summarize-real-model-matrix.mjs <matrix.json[,more.json]> <out-dir>");
  process.exit(2);
}
const rows = input.split(",").flatMap((f) => JSON.parse(readFileSync(f, "utf8")));
const textOf = (v) => v == null ? "" : typeof v === "string" ? v : Array.isArray(v) ? v.map(textOf).join("\n") : typeof v === "object" ? Object.values(v).map(textOf).join("\n") : "";
const forbidden = (reading) => {
  const t = textOf(reading);
  const hits = [];
  if (/\bcontactable\b/i.test(t)) hits.push("contactable");
  if (/\b(?:reachable|deliverable)\s+(?:members?|people|persons?|contacts?)\b/i.test(t)) hits.push("reachable/deliverable people");
  if (/\b(?:unique|distinct)\s+(?:members?|people|persons?)\b(?!\s+candidates?)/i.test(t)) hits.push("unqualified unique people");
  return hits;
};
const semanticDrop = (d) => /distinct-contact claim|row-with-email claim|valid-email-row claim|unique member\/people|ambiguous "contactable"|does not prove people/i.test(d?.reason ?? "");
const total = rows.length;
const narrated = rows.filter((r) => r.narrated).length;
const firstCall = rows.filter((r) => r.narrated && r.calls === 1).length;
const truncated = rows.reduce((a, r) => a + (r.truncated ?? 0), 0);
const droppedRows = rows.filter((r) => (r.dropped ?? []).length > 0);
const semanticRows = rows.filter((r) => (r.dropped ?? []).some(semanticDrop));
const survivingForbidden = rows.flatMap((r) => forbidden(r.reading).map((kind) => ({ sample: r.sample, purpose: r.purpose, tone: r.tone, kind })));
const groupBy = (key) => Object.fromEntries([...new Set(rows.map((r) => r[key]))].sort().map((v) => {
  const rs = rows.filter((r) => r[key] === v);
  return [v, { runs: rs.length, narrated: rs.filter((r) => r.narrated).length, firstCall: rs.filter((r) => r.narrated && r.calls === 1).length }];
}));
const summary = {
  generatedAt: new Date().toISOString(),
  runs: total,
  narrated,
  firstCallSuccess: firstCall,
  truncatedCalls: truncated,
  rowsWithDroppedFields: droppedRows.length,
  rowsWithSemanticContactDrops: semanticRows.length,
  survivingForbiddenVocabulary: survivingForbidden,
  bySample: groupBy("sample"),
  byPurpose: groupBy("purpose"),
  byTone: groupBy("tone"),
  failures: rows.filter((r) => r.error).map((r) => ({ sample: r.sample, purpose: r.purpose, tone: r.tone, error: r.error })),
};
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "summary.json"), JSON.stringify(summary, null, 2));
const lines = [
  "# Real-model QA matrix summary",
  "",
  `Runs: ${total}`,
  `Narrated: ${narrated}/${total}`,
  `First-call success: ${firstCall}/${total}`,
  `Truncated calls: ${truncated}`,
  `Rows with dropped fields: ${droppedRows.length}`,
  `Rows with semantic contact-count drops: ${semanticRows.length}`,
  `Surviving forbidden vocabulary: ${survivingForbidden.length}`,
  "",
  "Interpretation: semantic drops are the deterministic audit doing its job. They are counted separately from uncontrolled model failure; a dropped field either triggered a compliant redraft or left the deterministic report unnarrated rather than shipping a false claim.",
];
writeFileSync(join(outDir, "SUMMARY.md"), lines.join("\n") + "\n");
console.log(lines.slice(2, 8).join("\n"));
