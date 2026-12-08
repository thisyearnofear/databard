// Property/fuzz regression for identifier/date inference, row-vs-contact
// semantics, and overlapping duplicate/expired decisions. Seeded generation.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCsv, analyzeCommunityData } from "../bundle/community-health.js";
import { planRepair } from "../bundle/repair.js";
import { planReview, decisionImpact, decisionConflicts, applyDecisions } from "../bundle/groups.js";

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a += 0x6D2B79F5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (rand, arr) => arr[Math.floor(rand() * arr.length)];
const iso = (daysAgo) => new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10);
const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const norm = (v) => v.trim().replace(/^mailto:/i, "").replace(/^<+/, "").replace(/>+$/, "").trim().toLowerCase();

test("property: identifier-shaped columns never infer as dates across 120 generated sheets", () => {
  const rand = mulberry32(101);
  const headers = ["member_id", "memberId", "id", "uuid", "external_id", "member uuid"];
  for (let i = 0; i < 120; i += 1) {
    const h = pick(rand, headers);
    const style = pick(rand, ["m", "uuid", "digits", "mixed"]);
    const values = Array.from({ length: 8 }, (_, n) => {
      if (style === "m") return `M-${100 + n}`;
      if (style === "uuid") return `a1b2c3d4-e5f6-4718-89ab-cdef000000${String(n).padStart(2, "0")}`;
      if (style === "digits") return String(100000 + n);
      return `MBR-${String(n).padStart(3, "0")}-X`;
    });
    const report = analyzeCommunityData([h, "email"], values.map((v, n) => [v, `p${n}@example.org`]));
    assert.equal(report.columns.find((c) => c.name === h)?.kind, "text", `${h}/${style} inferred as date`);
  }
});

test("property: explicit plausible date formats still infer as dates", () => {
  const rand = mulberry32(202);
  for (let i = 0; i < 60; i += 1) {
    const year = 2000 + Math.floor(rand() * 25);
    const month = 1 + Math.floor(rand() * 12);
    const day = 1 + Math.floor(rand() * 28);
    const mm = String(month).padStart(2, "0");
    const dd = String(day).padStart(2, "0");
    const value = pick(rand, [`${year}-${mm}-${dd}`, `${year}/${month}/${day}`, `${month}/${day}/${year}`, `Jan ${day}, ${year}`, `${day} Jan ${year}`]);
    const report = analyzeCommunityData(["name", "joined_at"], [["A", value], ["B", value], ["C", value], ["D", value]]);
    assert.equal(report.columns.find((c) => c.name === "joined_at")?.kind, "date", `${value} did not infer as date`);
  }
});


test("member-candidate estimates collapse a repeated row once even when multiple email columns repeat", () => {
  const report = analyzeCommunityData(
    ["name", "email", "backup_email"],
    [
      ["A", "a@example.org", "a@example.org"],
      ["A duplicate", "A@example.org", "A@example.org"],
      ["B", "b@example.org", "b2@example.org"],
    ],
  );
  assert.equal(report.stats.duplicates, 2); // one repeated address in each email column
  assert.equal(report.stats.uniqueMemberCandidates, 2); // the repeated row is subtracted once
});

test("property: contact metric invariants hold across generated duplicate/case/malformed mixes", () => {
  const rand = mulberry32(303);
  for (let iter = 0; iter < 80; iter += 1) {
    const contacts = Array.from({ length: 2 + Math.floor(rand() * 4) }, (_, n) => `person${n}@example.org`);
    const rowCount = 6 + Math.floor(rand() * 20);
    const values = [];
    for (let n = 0; n < rowCount; n += 1) {
      const r = rand();
      if (r < 0.14) values.push("");
      else if (r < 0.24) values.push("not-an-email");
      else {
        const base = pick(rand, contacts);
        values.push(rand() < 0.35 ? base.toUpperCase() : base);
      }
    }
    const report = analyzeCommunityData(["name", "email"], values.map((email, n) => [`Person ${n}`, email]));
    const nonblank = values.filter((v) => v !== "");
    const validRaw = nonblank.filter((v) => EMAIL_RE.test(v.trim()));
    const counts = new Map();
    for (const v of nonblank) {
      const key = norm(v);
      if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const duplicateExtras = [...counts.values()].filter((n) => n > 1).reduce((a, n) => a + n - 1, 0);
    assert.equal(report.stats.rowsWithEmail, nonblank.length);
    assert.equal(report.stats.validEmails, validRaw.length);
    assert.equal(report.stats.distinctValidEmails, new Set(validRaw.map(norm)).size);
    assert.equal(report.stats.duplicates, duplicateExtras);
    assert.equal(report.stats.uniqueMemberCandidates, rowCount - duplicateExtras);
    assert.ok(report.stats.distinctValidEmails <= report.stats.validEmails);
    assert.ok(report.stats.validEmails <= report.stats.rowsWithEmail);
  }
});

function generatedOverlapPlan(seed) {
  const rand = mulberry32(seed);
  const rowsIn = [];
  const groups = 1 + Math.floor(rand() * 3);
  for (let g = 0; g < groups; g += 1) {
    const staleA = rand() < 0.65;
    rowsIn.push([`M-${g}A`, `Person ${g}`, `p${g}@example.org`, iso(staleA ? 400 : 20), "London"]);
    rowsIn.push([`M-${g}B`, `Person ${g} alt`, `p${g}@example.org`, iso(10), "Leeds"]);
  }
  rowsIn.push(["M-X", "Solo", "solo@example.org", iso(15), "Bath"]);
  const header = ["member_id", "name", "email", "joined_at", "city"];
  const repair = planRepair(header, rowsIn);
  const review = planReview(repair.header, repair.rows, ["joined_at"]);
  const decisions = {};
  for (const item of review.items) decisions[item.id] = item.kind === "duplicate" ? pick(rand, ["A", "B", "both"]) : pick(rand, ["keep", "drop"]);
  return { repair, review, decisions };
}

test("property: decision impact exactly predicts final rows for 150 generated decision combinations", () => {
  for (let seed = 500; seed < 650; seed += 1) {
    const { repair, review, decisions } = generatedOverlapPlan(seed);
    const impact = decisionImpact(review, repair.rows.length, decisions);
    const applied = applyDecisions(review, repair.rows, decisions, [], { allowConflicts: true });
    assert.equal(applied.rows.length, impact.finalRows, `seed ${seed}`);
    assert.equal(repair.rows.length - applied.rows.length, impact.removedRows, `seed ${seed}`);
  }
});

test("property: unconfirmed wipes block iff every group row is removed; confirmed outcome is order-independent", () => {
  for (let seed = 900; seed < 990; seed += 1) {
    const { repair, review, decisions } = generatedOverlapPlan(seed);
    const conflicts = decisionConflicts(review, decisions);
    const blocked = applyDecisions(review, repair.rows, decisions);
    assert.equal(blocked.blocked, conflicts.length > 0, `seed ${seed}`);
    if (conflicts.length) assert.equal(blocked.rows.length, repair.rows.length, `seed ${seed} changed rows while blocked`);
    const reversed = Object.fromEntries(Object.entries(decisions).reverse());
    const a = applyDecisions(review, repair.rows, decisions, [], { allowConflicts: true });
    const b = applyDecisions(review, repair.rows, reversed, [], { allowConflicts: true });
    assert.deepEqual(a.rows, b.rows, `seed ${seed} order-dependent final CSV`);
    assert.equal(a.removed, b.removed, `seed ${seed} order-dependent removal count`);
  }
});

test("generated identifiers never leak into date-column driven stale queues", () => {
  const { header, rows } = parseCsv(["member_id,name,email,joined_at", `M-101,Ada,ada@example.org,${iso(400)}`, `M-102,Ada Alt,Ada@example.org,${iso(10)}`].join("\n"));
  const report = analyzeCommunityData(header, rows);
  assert.equal(report.columns.find((c) => c.name === "member_id")?.kind, "text");
  assert.deepEqual(report.columns.filter((c) => c.kind === "date").map((c) => c.name), ["joined_at"]);
});
