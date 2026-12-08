// metrics.js — first-class metric semantics and row-free apply receipts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCsv, analyzeCommunityData } from "../bundle/community-health.js";
import { reportPayload } from "../bundle/reading.js";
import { metricsForPayload, visibleMetrics, metricSemantics } from "../bundle/metrics.js";
import { buildApplyReceipt } from "../bundle/groups.js";

const { header, rows } = parseCsv([
  "member_id,name,email",
  "M-101,Ada,ada@example.org",
  "M-102,Ada Again,Ada@example.org",
  "M-103,Ben,ben@example.org",
  "M-104,No Email,",
].join("\n"));
const report = analyzeCommunityData(header, rows);
const payload = reportPayload(report);

test("the scorer exposes unique member candidates as first-class stats", () => {
  assert.equal(report.stats.uniqueMemberCandidates, 3);
  assert.equal(report.stats.rowsWithEmail, 3);
  assert.equal(report.stats.distinctValidEmails, 2);
});

test("reportPayload embeds machine-readable metric entries beside exact definitions", () => {
  const byKey = Object.fromEntries(payload.metrics.map((m) => [m.key, m]));
  assert.equal(byKey.rowCount.value, 4);
  assert.equal(byKey.rowsWithEmail.value, 3);
  assert.equal(byKey.validEmailRows.value, 3);
  assert.equal(byKey.distinctValidEmailContacts.value, 2);
  assert.equal(byKey.uniqueMemberCandidates.value, 3);
  assert.equal(byKey.rowCount.unit, "row");
  assert.equal(byKey.distinctValidEmailContacts.unit, "contact");
  assert.equal(byKey.uniqueMemberCandidates.unit, "candidate");
  assert.equal(byKey.rowsWithEmail.rowLevel, true);
  assert.equal(byKey.distinctValidEmailContacts.rowLevel, false);
  assert.equal(byKey.rowsWithEmail.scope, "row");
  assert.equal(byKey.distinctValidEmailContacts.scope, "contact");
  assert.equal(byKey.uniqueMemberCandidates.scope, "candidate");
  assert.equal(byKey.emptyCellsPercent.scope, "cell");
  assert.equal(byKey.distinctValidEmailContacts.definition, undefined, "model payload keeps definitions once in metricSemantics");
  assert.match(payload.metricSemantics.distinctValidEmailContacts.definition, /does not prove deliverability/);
  assert.match(payload.metricSemantics.uniqueMemberCandidates.definition, /not a verified count of people/);
});

test("the payload carries the metric semantics contract, not just bare numbers", () => {
  const encoded = JSON.stringify(payload);
  assert.ok(encoded.includes('"metricSemantics"'));
  assert.ok(encoded.includes("Rows are not people"));
  assert.ok(encoded.includes("not a verified count of people"));
});

test("older payloads without metric entries derive compatibility metric rows", () => {
  const oldPayload = { rowCount: 4, derived: { rowsWithEmail: 3, validEmailRows: 3, distinctValidEmailContacts: 2, uniqueMemberCandidates: 3, emptyCellsPercent: 10 } };
  const byKey = Object.fromEntries(metricsForPayload(oldPayload).map((m) => [m.key, m]));
  assert.equal(byKey.rowsWithEmail.value, 3);
  assert.equal(byKey.distinctValidEmailContacts.value, 2);
  assert.equal(visibleMetrics(oldPayload).length, 6);
  assert.equal(metricSemantics().rowCount.unit, "row");
});



test("unknown future metric keys are ignored by older compatibility readers", () => {
  const futurePayload = { rowCount: 4, metrics: [
    { key: "rowCount", value: 4 },
    { key: "futureAiMagicCount", value: 99, label: "invented future metric" },
  ] };
  const keys = metricsForPayload(futurePayload).map((m) => m.key);
  assert.deepEqual(keys, ["rowCount"]);
});

test("visibleMetrics rehydrates definitions stripped from the compact model payload", () => {
  const byKey = Object.fromEntries(visibleMetrics(payload).map((m) => [m.key, m]));
  assert.match(byKey.distinctValidEmailContacts.definition, /does not prove deliverability/);
  assert.match(byKey.uniqueMemberCandidates.definition, /not a verified count of people/);
});

test("visible metric phrasing never collapses rows into contacts", () => {
  const phrases = visibleMetrics(payload).map((m) => m.display);
  assert.ok(phrases.includes("3 rows with email"));
  assert.ok(phrases.includes("3 rows with well-formed email"));
  assert.ok(phrases.includes("2 distinct email contacts"));
  assert.ok(phrases.includes("3 unique member candidates"));
  assert.ok(!phrases.includes("3 unique contacts"));
});

test("buildApplyReceipt is row-free and records the final apply shape", () => {
  const impact = { startRows: 4, finalRows: 2, removedRows: 2, duplicateDecisionRows: 1, expiredDecisionRows: 1, overlapRows: 0 };
  const applied = {
    confirmed: 2,
    conflicts: [{ groupId: "group-1", keyColumn: "email", rowsInGroup: 2 }],
    changes: [
      { kind: "repair-note", column: "email", count: 1 },
      { kind: "review-duplicate", column: "email", count: 1 },
      { kind: "review-stale", column: "joined_at", count: 1 },
      { kind: "review-conflict", column: "email", count: 2 },
    ],
  };
  const receipt = buildApplyReceipt(impact, applied, "abc123", 1234);
  assert.equal(receipt.v, 1);
  assert.equal(receipt.at, 1234);
  assert.equal(receipt.startRows, 4);
  assert.equal(receipt.finalRows, 2);
  assert.equal(receipt.confirmedDecisions, 2);
  assert.equal(receipt.outputCsvSha256, "abc123");
  assert.deepEqual(receipt.decisions, [
    { kind: "review-duplicate", column: "email", count: 1 },
    { kind: "review-stale", column: "joined_at", count: 1 },
    { kind: "review-conflict", column: "email", count: 2 },
  ]);
  assert.deepEqual(receipt.wholeGroupRemovals, [{ groupId: "group-1", keyColumn: "email", rowsInGroup: 2 }]);
  const encoded = JSON.stringify(receipt);
  for (const leaked of ["ada@example.org", "Ada Again", "M-101"]) assert.ok(!encoded.includes(leaked));
});

test("a full receipt records keep/both choices as row-free decisions too", () => {
  const review = { items: [
    {
      id: "group-1", kind: "duplicate", keyColumn: "email", memberIdx: [0, 1],
      rows: [
        { index: 0, label: "A", daysOld: null, emptyCells: 0 },
        { index: 1, label: "B", daysOld: null, emptyCells: 1 },
      ],
    },
    { id: "stale-1", kind: "stale", dateColumn: "joined_at", row: { index: 0, label: "A" } },
  ] };
  const impact = { startRows: 2, finalRows: 2, removedRows: 0, duplicateDecisionRows: 0, expiredDecisionRows: 0, overlapRows: 0 };
  const receipt = buildApplyReceipt(impact, { confirmed: 2, conflicts: [], changes: [] }, "abc123", 1234, {
    review,
    decisions: { "group-1": "both", "stale-1": "keep" },
  });
  assert.equal(receipt.confirmedDecisions, 2);
  assert.deepEqual(receipt.decisions, [
    { itemId: "group-1", kind: "duplicate", column: "email", choice: "both", rowsSelectedForRemoval: 0 },
    { itemId: "stale-1", kind: "stale", column: "joined_at", choice: "keep", rowsSelectedForRemoval: 0 },
  ]);
  const encoded = JSON.stringify(receipt);
  assert.ok(!encoded.includes("ada@example.org"));
});
