// groups.js — the resolve step: duplicate groups a person must judge, expired
// rows with their rule, masked facts for the model, and confirmed apply.

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  planReview,
  maskedReviewPayload,
  suggest,
  choicesFor,
  applyDecisions,
  decisionConflicts,
  decisionImpact,
  STALE_ROW_DAYS,
  MAX_GROUP_SHOWN,
} from "../bundle/groups.js";
import { planRepair } from "../bundle/repair.js";
import { parseCsv, SAMPLES } from "../bundle/community-health.js";

const DAY = 86_400_000;
const iso = (daysAgo) => new Date(Date.now() - daysAgo * DAY).toISOString().slice(0, 10);

const header = ["name", "email", "city", "joined_at", "phone"];
const rows = [
  ["Amara Osei", "amara@example.org", "London", iso(120), "+44 20 7000 0000"],
  ["Ben Clarke", "ben@example.org", "Bristol", iso(10), ""],
  ["Amara Osei", "AMARA@Example.org", "London", iso(9), "+44 20 7000 0001"],
  ["Chloe Tan", "chloe@example.org", "Leeds", iso(400), ""], // expired (>365)
  ["Dan Kowalski", "dan@example.org", "Leeds", iso(20), ""],
  ["Amara Osei", "amara@example.org", "London", iso(120), "+44 20 7000 0000"], // exact copy of row 0
];

function plan(rowsIn, headerIn = header, dateCols = ["joined_at"]) {
  const repair = planRepair(headerIn, rowsIn);
  return { repair, review: planReview(repair.header, repair.rows, dateCols) };
}

// ── grouping ─────────────────────────────────────────────────────────────

test("groups same-email rows that disagree; exact copies are left to repair", () => {
  const { repair, review } = plan(rows);
  assert.equal(repair.rows.length, 5); // the exact copy merged automatically
  assert.equal(repair.duplicateCount, 1);
  const groups = review.items.filter((i) => i.kind === "duplicate");
  assert.equal(groups.length, 1);
  const g = groups[0];
  assert.equal(g.keyColumn, "email");
  assert.deepEqual(g.memberIdx, [0, 2]); // indexes into the repaired rows
  assert.deepEqual(g.rows.map((r) => r.label), ["A", "B"]);
  assert.ok(g.differing.includes("joined_at"));
  assert.ok(g.differing.includes("phone"));
  assert.deepEqual(g.sameOn, 2); // name + city
});

test("the masked facts describe each member without a value", () => {
  const { review } = plan(rows);
  const g = review.items.find((i) => i.kind === "duplicate");
  const [a, b] = g.rows;
  assert.ok(Math.abs(a.daysOld - 120) <= 1);
  assert.ok(Math.abs(b.daysOld - 9) <= 1);
  assert.equal(a.dateColumn, "joined_at");
  assert.deepEqual(a.missingValueIn, []);
  assert.deepEqual(b.missingValueIn, []);
  assert.equal(a.emptyCells, 0);
  assert.deepEqual(b.hasValueIn, ["joined_at", "phone"]);
});

test("stale rows are flagged with their date column and the rule", () => {
  const { review } = plan(rows);
  const stale = review.items.filter((i) => i.kind === "stale");
  assert.equal(stale.length, 1);
  assert.equal(stale[0].dateColumn, "joined_at");
  assert.ok(Math.abs(stale[0].daysOld - 400) <= 1);
  assert.ok(stale[0].daysOld > STALE_ROW_DAYS);
});

test("a sheet without date columns has no stale items", () => {
  const noDates = [
    ["Amara Osei", "amara@example.org", "London"],
    ["Ben Clarke", "ben@example.org", "Bristol"],
    ["Amara Osei", "amara@example.org", "Leeds"],
  ];
  const { review } = plan(noDates, ["name", "email", "city"], []);
  assert.equal(review.items.filter((i) => i.kind === "stale").length, 0);
  assert.equal(review.items.filter((i) => i.kind === "duplicate").length, 1);
});

// ── masking — the model may never see a value ─────────────────────────────

test("maskedReviewPayload carries no cell value from the sheet", () => {
  const { review } = plan(rows);
  const masked = maskedReviewPayload(review);
  const json = JSON.stringify(masked);
  for (const value of [
    "amara@example.org",
    "Amara Osei",
    "London",
    "+44 20 7000 0001",
    "Chloe Tan",
  ]) {
    assert.ok(!json.includes(value), `masked payload leaked: ${value}`);
  }
  // but it does carry the labels, columns and day counts the model reasons over
  assert.ok(json.includes('"A"') || json.includes("A"));
  assert.ok(json.includes("joined_at"));
  assert.ok(masked.summary.duplicateGroups === 1);
  assert.ok(masked.summary.staleRows === 1);
});

test("the payload caps groups and says how many were held back", () => {
  const many = [];
  for (let i = 0; i < 10; i += 1) {
    many.push([`Name ${i}`, `p${i}@example.org`, "London", iso(30), ""]);
    many.push([`Name ${i} alt`, `p${i}@example.org`, "Leeds", iso(29), "x"]);
  }
  const { review } = plan(many);
  const masked = maskedReviewPayload(review, 8);
  assert.equal(masked.groups.length, 8);
  assert.equal(masked.summary.groupsHeldBack, 2);
  assert.equal(masked.summary.duplicateGroups, 10);
});

// ── the deterministic suggestion — a rule the user can see ───────────────

test("suggest: the newest dated row wins; ties go to the fuller row", () => {
  const { review } = plan(rows);
  const g = review.items.find((i) => i.kind === "duplicate");
  const s = suggest(g);
  assert.equal(s.choice, "B"); // 9 days old beats 120
  assert.match(s.rule, /newest "joined_at" wins/);
});

test("suggest: no dates → the fuller row wins; first on a full tie", () => {
  const tie = plan(
    [
      ["Amara Osei", "amara@example.org", "London"],
      ["Amara Osei", "amara@example.org", "London"],
      ["Amara Osei", "amara@example.org", "Leeds"],
    ],
    ["name", "email", "city"],
    [],
  );
  const g = tie.review.items.find((i) => i.kind === "duplicate");
  // rows 0 and 2 both have a city — the group differs on city only
  assert.equal(suggest(g).choice, "A");
});

test("suggest: an expired row is never auto-dropped", () => {
  const { review } = plan(rows);
  const stale = review.items.find((i) => i.kind === "stale");
  const s = suggest(stale);
  assert.equal(s.choice, "keep");
  assert.match(s.rule, /never dropped automatically/);
});

test("choicesFor lists labels plus both, or keep and drop", () => {
  const { review } = plan(rows);
  const g = review.items.find((i) => i.kind === "duplicate");
  assert.deepEqual(choicesFor(g), ["A", "B", "both"]);
  const stale = review.items.find((i) => i.kind === "stale");
  assert.deepEqual(choicesFor(stale), ["keep", "drop"]);
});

// ── confirmed apply ───────────────────────────────────────────────────────

test("applyDecisions merges the confirmed pick and drops the rest of the group", () => {
  const { repair, review } = plan(rows);
  const out = applyDecisions(review, repair.rows, { "group-1": "A" });
  assert.equal(out.removed, 1);
  assert.ok(out.rows.every((r) => r[1] !== "AMARA@Example.org"));
  const dupe = out.changes.find((c) => c.kind === "review-duplicate");
  assert.equal(dupe.count, 1);
  assert.match(dupe.text, /you confirmed|confirmed/);
});

test("keep-both merges nothing; a stale drop removes exactly that row", () => {
  const { repair, review } = plan(rows);
  const both = applyDecisions(review, repair.rows, { "group-1": "both" });
  assert.equal(both.removed, 0);

  const out = applyDecisions(review, repair.rows, { "group-1": "both", "stale-1": "drop" });
  assert.equal(out.removed, 1);
  assert.ok(out.rows.every((r) => r[0] !== "Chloe Tan"));
  const staleLog = out.changes.find((c) => c.kind === "review-stale");
  assert.match(staleLog.text, /you confirmed/);
});

test("an unconfirmed item falls back to the suggestion, never to a silent drop", () => {
  const { repair, review } = plan(rows);
  const out = applyDecisions(review, repair.rows, {}); // suggestion: keep B, keep the stale row
  assert.equal(out.removed, 1); // the group's older row
  assert.ok(out.rows.some((r) => r[0] === "Chloe Tan")); // stale stays — kept, not dropped
});


test("confirmed counts keep/both decisions too, not only row-removing choices", () => {
  const { repair, review } = plan(rows);
  const out = applyDecisions(review, repair.rows, { "group-1": "both", "stale-1": "keep" });
  assert.equal(out.removed, 0);
  assert.equal(out.confirmed, 2);
});

test("unconfirmed fallback decisions are not counted as explicit confirmations", () => {
  const { repair, review } = plan(rows);
  const out = applyDecisions(review, repair.rows, {});
  assert.equal(out.confirmed, 0);
});

test("the change log never carries a cell value", () => {
  const { repair, review } = plan(rows);
  const out = applyDecisions(review, repair.rows, { "group-1": "A", "stale-1": "drop" });
  const log = JSON.stringify(out.changes);
  for (const value of ["amara@example.org", "Amara Osei", "Chloe Tan", "London", "+44 20 7000 0001"]) {
    assert.ok(!log.includes(value), `change log leaked: ${value}`);
  }
});

test("a group larger than the label cap still merges every extra member", () => {
  const many = [
    ["Ada", "ada@example.org", "London"],
    ["Ada", "ada@example.org", "Leeds"],
    ["Ada", "ada@example.org", "Bath"],
    ["Ada", "ada@example.org", "Ely"],
    ["Ada", "ada@example.org", "Rye"],
    ["Zoe", "zoe@example.org", "Rye"],
  ];
  const { repair, review } = plan(many, ["name", "email", "city"], []);
  const g = review.items.find((i) => i.kind === "duplicate");
  assert.equal(g.rows.length, MAX_GROUP_SHOWN);
  assert.equal(g.memberIdx.length, 5);
  const out = applyDecisions(review, repair.rows, { "group-1": "A" });
  assert.equal(out.removed, 4);
  assert.ok(out.rows.some((r) => r[0] === "Zoe"));
});

test("the shipped samples produce an honest queue — no value ever masked-bleeds", () => {
  for (const sample of SAMPLES) {
    const { header: h, rows: r } = parseCsv(sample.csv);
    const repair = planRepair(h, r);
    const dateCols = repair.header.filter((name, i) =>
      r.some((row) => row[i] && !isNaN(new Date(row[i]).getTime())));
    const review = planReview(repair.header, repair.rows, dateCols);
    const masked = JSON.stringify(maskedReviewPayload(review));
    for (const row of r) {
      for (const cell of row) {
        const v = String(cell ?? "").trim();
        if (v.length >= 4) assert.ok(!masked.includes(v), `${sample.key}: masked payload leaked "${v}"`);
      }
    }
  }
});

// ── cross-item conflicts — the reviewer's release-blocking case ──────────

function overlapPlan() {
  const h = ["member_id", "name", "email", "joined_at"];
  const r = [
    ["M-101", "Ada", "ada@example.org", iso(400)], // stale, duplicate row A
    ["M-102", "Ada A", "ada@example.org", iso(10)], // duplicate row B
    ["M-103", "Ben", "ben@example.org", iso(20)],
  ];
  return plan(r, h, ["joined_at"]);
}

test("decisionConflicts catches keep-A plus drop-the-same-expired-row before apply", () => {
  const { review } = overlapPlan();
  const conflicts = decisionConflicts(review, { "group-1": "A", "stale-1": "drop" });
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].type, "erases-group");
  assert.equal(conflicts[0].rowsInGroup, 2);
  assert.match(conflicts[0].message, /removes all 2 rows/);
  assert.match(conflicts[0].message, /explicitly confirm/);
});

test("applyDecisions blocks an unconfirmed cross-item wipe and changes nothing", () => {
  const { repair, review } = overlapPlan();
  const out = applyDecisions(review, repair.rows, { "group-1": "A", "stale-1": "drop" });
  assert.equal(out.blocked, true);
  assert.equal(out.conflicts.length, 1);
  assert.equal(out.removed, 0);
  assert.equal(out.rows.length, repair.rows.length);
});

test("explicit confirmation applies the wipe and the change log states the final outcome", () => {
  const { repair, review } = overlapPlan();
  const out = applyDecisions(
    review,
    repair.rows,
    { "group-1": "A", "stale-1": "drop" },
    [],
    { allowConflicts: true },
  );
  assert.equal(out.blocked, false);
  assert.equal(out.removed, 2);
  assert.ok(out.rows.some((r) => r[0] === "M-103"));
  assert.ok(out.rows.every((r) => r[0] !== "M-101" && r[0] !== "M-102"));
  const conflictLog = out.changes.find((c) => c.kind === "review-conflict");
  assert.match(conflictLog?.text ?? "", /all 2 rows/);
  assert.match(conflictLog?.text ?? "", /explicit confirmation/);
});

test("the non-conflicting review combinations still apply cleanly", () => {
  const { repair, review } = overlapPlan();

  const keepAKeepExpired = applyDecisions(review, repair.rows, { "group-1": "A", "stale-1": "keep" });
  assert.equal(keepAKeepExpired.blocked, false);
  assert.equal(keepAKeepExpired.conflicts.length, 0);
  assert.equal(keepAKeepExpired.removed, 1);
  assert.ok(keepAKeepExpired.rows.some((r) => r[0] === "M-101"));
  assert.ok(keepAKeepExpired.rows.every((r) => r[0] !== "M-102"));

  const keepBDropExpired = applyDecisions(review, repair.rows, { "group-1": "B", "stale-1": "drop" });
  assert.equal(keepBDropExpired.blocked, false);
  assert.equal(keepBDropExpired.conflicts.length, 0);
  assert.equal(keepBDropExpired.removed, 1);
  assert.ok(keepBDropExpired.rows.some((r) => r[0] === "M-102"));
  assert.ok(keepBDropExpired.rows.every((r) => r[0] !== "M-101"));
});

test("keep-both plus one expired drop is not a whole-group wipe", () => {
  const { repair, review } = overlapPlan();
  const out = applyDecisions(review, repair.rows, { "group-1": "both", "stale-1": "drop" });
  assert.equal(out.blocked, false);
  assert.equal(out.conflicts.length, 0);
  assert.equal(out.removed, 1);
  assert.ok(out.rows.some((r) => r[0] === "M-102"));
});

test("decisionImpact counts category selections, overlap and final rows before apply", () => {
  const { repair, review } = overlapPlan();

  const safe = decisionImpact(review, repair.rows.length, { "group-1": "A", "stale-1": "keep" });
  assert.deepEqual({ ...safe, conflicts: undefined }, {
    startRows: 3,
    finalRows: 2,
    removedRows: 1,
    duplicateDecisionRows: 1,
    expiredDecisionRows: 0,
    overlapRows: 0,
    conflicts: undefined,
  });

  const wipe = decisionImpact(review, repair.rows.length, { "group-1": "A", "stale-1": "drop" });
  assert.equal(wipe.startRows, 3);
  assert.equal(wipe.finalRows, 1);
  assert.equal(wipe.removedRows, 2);
  assert.equal(wipe.duplicateDecisionRows, 1);
  assert.equal(wipe.expiredDecisionRows, 1);
  assert.equal(wipe.overlapRows, 0); // complementary decisions wipe the group; they do not select the same row
  assert.equal(wipe.conflicts.length, 1);

  const overlapping = decisionImpact(review, repair.rows.length, { "group-1": "B", "stale-1": "drop" });
  assert.equal(overlapping.duplicateDecisionRows, 1);
  assert.equal(overlapping.expiredDecisionRows, 1);
  assert.equal(overlapping.overlapRows, 1);
  assert.equal(overlapping.removedRows, 1);

  const both = decisionImpact(review, repair.rows.length, { "group-1": "both", "stale-1": "drop" });
  assert.equal(both.finalRows, 2);
  assert.equal(both.removedRows, 1);
  assert.equal(both.overlapRows, 0);
  assert.equal(both.conflicts.length, 0);
});
