// recovery.js — checkpoint envelope + saved readings.

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  ACTIVE_TASK_KEY,
  validateCheckpoint,
  readActiveTask,
  writeCheckpoint,
  clearCheckpoint,
  saveReading,
  readLastReading,
  listReadings,
} from "../bundle/recovery.js";
import { reportPayload } from "../bundle/reading.js";
import { parseCsv, analyzeCommunityData, SAMPLES } from "../bundle/community-health.js";
import { fakeAnna } from "./fake-anna.js";

const { header, rows } = parseCsv(SAMPLES[0].csv);
const payload = reportPayload(analyzeCommunityData(header, rows));

function cp(extra = {}) {
  return { v: 1, id: "run-1", stage: "reading", tone: "straight", purpose: "cleanup", payload, ...extra };
}

test("a well-formed checkpoint validates; bad envelopes are corrupt", () => {
  assert.ok(validateCheckpoint(cp()).checkpoint);
  assert.ok(validateCheckpoint({}).corrupt);
  assert.ok(validateCheckpoint(cp({ v: 2 })).corrupt);
  assert.ok(validateCheckpoint(cp({ stage: "scoring" })).corrupt);
  assert.ok(validateCheckpoint(cp({ tone: "mean" })).corrupt);
  assert.ok(validateCheckpoint(cp({ purpose: "vibes" })).corrupt);
  assert.ok(validateCheckpoint(cp({ payload: { ...payload, score: "high" } })).corrupt);
  assert.ok(validateCheckpoint(cp({ payload: { ...payload, columns: [{ name: "x", samples: ["a@b.co"] }] } })).corrupt);
  assert.ok(validateCheckpoint(cp({ sheet: { name: "London list", key: "london list" } })).checkpoint);
  assert.ok(validateCheckpoint(cp({ sheet: { name: "London list" } })).corrupt);
});

test("the checkpoint carries the payload only — no rows, no samples", async () => {
  const anna = fakeAnna();
  await writeCheckpoint(anna, cp());
  const stored = JSON.stringify(anna.store.get(ACTIVE_TASK_KEY));
  const messy = SAMPLES.find((s) => s.key === "messy");
  const { rows: rawRows } = parseCsv(messy.csv);
  for (const cell of rawRows.flat()) {
    if (cell.includes("@")) assert.ok(!stored.includes(cell), `row value leaked: ${cell}`);
  }
  assert.ok(!stored.includes("amara.osei"), "member email must not be in the checkpoint");
});

test("read → resume carries the payload to the model call", async () => {
  const anna = fakeAnna();
  await writeCheckpoint(anna, cp());
  const res = await readActiveTask(anna);
  assert.equal(res.status, "valid");
  assert.equal(res.checkpoint.stage, "reading");
  assert.equal(res.checkpoint.payload.score, payload.score);
});

test("a corrupt checkpoint is reported and kept", async () => {
  const anna = fakeAnna();
  anna.store.set(ACTIVE_TASK_KEY, { nope: 1 });
  const res = await readActiveTask(anna);
  assert.equal(res.status, "corrupt");
  assert.deepEqual(anna.store.get(ACTIVE_TASK_KEY), { nope: 1 });
});

test("saveReading writes readings/<ts> and readings/last", async () => {
  const anna = fakeAnna();
  const record = { payload, reading: { headline: "h", claim: "c", risk: "r", steps: ["s"] }, narrated: true, tone: "straight", purpose: "cleanup", at: 1700000000000 };
  await saveReading(anna, record);
  const back = await readLastReading(anna);
  assert.equal(back.reading.headline, "h");
  await clearCheckpoint(anna);
  assert.equal((await readActiveTask(anna)).status, "none");
});

test("listReadings returns saved readings newest-first, capped", async () => {
  const anna = fakeAnna();
  for (let i = 0; i < 7; i += 1) {
    await saveReading(anna, {
      payload: { ...payload, score: 40 + i },
      reading: null, narrated: false, tone: "straight", purpose: "cleanup",
      at: 1_700_000_000_000 + i * 1000,
    });
  }
  const readings = await listReadings(anna, 5);
  assert.equal(readings.length, 5); // capped
  const scores = readings.map((r) => r.payload.score);
  assert.deepEqual(scores, [46, 45, 44, 43, 42]); // newest first
});

test("listReadings skips unreadable entries and never throws on junk", async () => {
  const anna = fakeAnna();
  await saveReading(anna, { payload, reading: null, narrated: false, tone: "straight", purpose: "cleanup", at: 1700000000000 });
  anna.store.set("readings/not-a-number", { junk: true });
  anna.store.set("readings/1700000099999", "corrupt-entry");
  const readings = await listReadings(anna, 5);
  assert.equal(readings.length, 1); // the junk keys resolve to unusable records and are skipped
  assert.equal(readings[0].payload.score, payload.score);
});
