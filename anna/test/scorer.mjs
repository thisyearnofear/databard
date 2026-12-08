// Scorer drift + sample sanity. The bundle's community-health.js must be
// byte-identical to a fresh transpile of src/lib/community-health.ts —
// regenerate with `node scripts/build-anna-scorer.mjs`.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

import { parseCsv, analyzeCommunityData, verdictFor, SAMPLES } from "../bundle/community-health.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SRC = join(root, "src/lib/community-health.ts");
const OUT = join(root, "anna/bundle/community-health.js");

const HEADER = `// GENERATED FILE — do not edit.
// Emitted by scripts/build-anna-scorer.mjs from src/lib/community-health.ts
// (ts.transpileModule, ESM, ES2022). Regenerate after any scorer change;
// anna/test/scorer.mjs fails on drift.
`;

test("generated scorer matches a fresh transpile (no drift)", () => {
  const src = readFileSync(SRC, "utf8");
  const { outputText } = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
    fileName: "community-health.ts",
  });
  assert.equal(readFileSync(OUT, "utf8"), HEADER + outputText);
});

test("all three SAMPLES score to stable report shapes", () => {
  for (const s of SAMPLES) {
    const { header, rows } = parseCsv(s.csv);
    const report = analyzeCommunityData(header, rows);
    assert.equal(typeof report.score, "number");
    assert.ok(report.score >= 0 && report.score <= 100);
    assert.ok(["healthy", "at-risk", "critical"].includes(report.label));
    assert.ok(Array.isArray(report.checks) && report.checks.length > 0);
    assert.ok(report.checks.every((c) => ["pass", "partial", "fail"].includes(c.state)));
    assert.equal(report.rowCount, rows.length);
    assert.equal(report.columnCount, header.length);
    assert.ok(typeof verdictFor(report).title === "string" && verdictFor(report).title.length > 0);
  }
});

test("the three samples land in three different places", () => {
  const scores = SAMPLES.map((s) => {
    const { header, rows } = parseCsv(s.csv);
    return analyzeCommunityData(header, rows).score;
  });
  assert.ok(scores[1] > scores[0], "healthy beats messy");
  assert.ok(scores[0] > scores[2] || scores[1] > scores[2], "stale scores worst");
});

test("member ids do not infer as dates, and an explicit name column wins", () => {
  const csv = [
    "member_id,name,email,joined_at",
    "M-101,Ada Lovelace,ada@example.org,2024-01-02",
    "M-102,Ada Lovelace,Ada@example.org,2024-01-03",
    "M-103,Ben Bitdiddle,ben@example.org,2024-01-04",
    "M-104,No Email,,2024-01-05",
  ].join("\n");
  const { header, rows } = parseCsv(csv);
  const report = analyzeCommunityData(header, rows);
  const kinds = Object.fromEntries(report.columns.map((c) => [c.name, c.kind]));
  assert.equal(kinds.member_id, "text");
  assert.equal(kinds.joined_at, "date");
  const camel = analyzeCommunityData(["memberId", "email"], [["M-1", "a@example.org"], ["M-2", "b@example.org"]]);
  assert.equal(camel.columns.find((c) => c.name === "memberId")?.kind, "text");
  assert.match(report.checks.find((c) => c.id === "identity")?.detail ?? "", /name column "name"/);
  assert.doesNotMatch(report.checks.find((c) => c.id === "identity")?.detail ?? "", /member_id/);
});

test("contact metrics separate rows from distinct normalised email contacts", () => {
  const csv = [
    "member_id,name,email",
    "M-101,Ada,ada@example.org",
    "M-102,Ada Again,Ada@example.org",
    "M-103,Ben,ben@example.org",
    "M-104,No Email,",
  ].join("\n");
  const { header, rows } = parseCsv(csv);
  const report = analyzeCommunityData(header, rows);
  assert.equal(report.stats.rowsWithEmail, 3);
  assert.equal(report.stats.validEmails, 3);
  assert.equal(report.stats.distinctValidEmails, 2);
  assert.match(report.checks.find((c) => c.id === "contactable")?.detail ?? "", /3 rows have email/);
  assert.match(report.checks.find((c) => c.id === "contactable")?.detail ?? "", /2 distinct valid addresses/);
});

test("repairable email wrappers are not counted valid as pasted", () => {
  const { header, rows } = parseCsv([
    "name,email",
    "Good,good@example.org",
    "Mailto,mailto:good@example.org",
    "Angle,<good@example.org>",
  ].join("\n"));
  const report = analyzeCommunityData(header, rows);
  assert.equal(report.stats.rowsWithEmail, 3);
  assert.equal(report.stats.validEmails, 1);
  assert.equal(report.stats.distinctValidEmails, 1);
});
