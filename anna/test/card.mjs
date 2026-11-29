// card.js + share.js — the public receipt: a self-contained page per reading,
// published through the documented files→share flow. The card can never
// carry a member value: it renders the record, and the record never holds
// a row.

import { test } from "node:test";
import assert from "node:assert/strict";

import { buildCardHtml, cardMeta } from "../bundle/card.js";
import { publishCard, shareErrorMessage } from "../bundle/share.js";
import { fakeAnna, wireFakeFetch } from "./fake-anna.js";
import { reportPayload } from "../bundle/reading.js";
import { parseCsv, analyzeCommunityData, SAMPLES } from "../bundle/community-health.js";

const messy = SAMPLES.find((s) => s.key === "messy");
const { header, rows } = parseCsv(messy.csv);
const payload = reportPayload(analyzeCommunityData(header, rows));
const record = {
  payload,
  reading: {
    headline: 'The "email" column is doing the damage',
    verdict: 'Fine to send once the "email" duplicate is merged.',
    claim: "You can defend 9 unique members today.",
    risk: "One recipient gets two invites.",
    steps: ["Merge the duplicate rows."],
    priority: null,
    decisions: null,
  },
  narrated: true,
  tone: "straight",
  purpose: "sponsor",
  at: 1_760_000_000_000,
  repair: {
    summary: "1 confirmed decision · 10 → 9 rows",
    changes: [{ kind: "review-duplicate", column: "email", count: 1, text: 'Merged 1 duplicate row on "email" — kept B, you confirmed' }],
  },
  sinceLast: null,
};

test("cardMeta names the score in the title and the shape in the description", () => {
  const meta = cardMeta(record);
  assert.match(meta.title, /DataBard health report — \d+\/100/);
  assert.match(meta.description, /rows × \d+ columns/);
});

test("the card is self-contained: one file, no scripts, no external requests", () => {
  const html = buildCardHtml(record, "2026-11-29T12:00:00.000Z");
  assert.ok(html.startsWith("<!DOCTYPE html>"));
  assert.ok(html.includes("<style>"));
  assert.ok(!/<script/i.test(html), "no scripts — the share host never renders for you");
  assert.ok(!/src="https?:\/\//i.test(html), "no external subresources");
  assert.ok(!/href="https?:\/\//i.test(html), "no external links");
  assert.ok(/<meta name="viewport"/.test(html), "it is a standalone page, not an iframe shell");
});

test("the card shows the score, the checks, the reading and the change log", () => {
  const html = buildCardHtml(record, "2026-11-29T12:00:00.000Z");
  assert.ok(html.includes(String(payload.score)));
  assert.ok(html.includes(payload.label));
  for (const c of payload.checks) assert.ok(html.includes(c.name), `check missing: ${c.name}`);
  // quoted column names ship HTML-escaped — the wording must survive intact
  assert.ok(html.includes("The &quot;email&quot; column is doing the damage"));
  assert.ok(html.includes("Fine to send once the &quot;email&quot; duplicate is merged."));
  assert.ok(html.includes("Merged 1 duplicate row"));
  assert.ok(html.includes("2026-11-29"));
  assert.ok(/never a row of the underlying sheet/.test(html), "privacy note missing");
});

test("the card escapes user-derived text — a hostile finding cannot inject markup", () => {
  const hostile = JSON.parse(JSON.stringify(record));
  hostile.payload.checks = [{ name: "</style><script>alert(1)</script>", state: "fail", detail: "<img src=x onerror=alert(2)>" }];
  const html = buildCardHtml(hostile);
  // no raw markup can appear — only entities
  assert.ok(!/<script/i.test(html), "raw script tag leaked into the card");
  assert.ok(!/<img /i.test(html), "raw img tag leaked into the card");
  assert.ok(html.includes("&lt;script&gt;"), "the hostile text is shown, escaped");
});

test("the card carries no member value, even from the messy sample", () => {
  const html = buildCardHtml(record);
  for (const row of rows) {
    for (const cell of row) {
      const v = String(cell ?? "").trim();
      if (v.length >= 4) assert.ok(!html.includes(v), `card leaked: ${v}`);
    }
  }
});

test("the unnarrated card falls back to the deterministic verdict", () => {
  const html = buildCardHtml({ ...record, reading: null, narrated: false });
  assert.ok(html.includes(payload.verdict));
  assert.ok(!html.includes("What you can say"));
});

// ── the publish flow: files → share, exactly the documented shape ────────

test("publishCard uploads one finalized html file and publishes its path", async () => {
  const anna = fakeAnna();
  const restore = wireFakeFetch(anna);
  try {
    const pub = await publishCard(anna, record);
    assert.match(pub.url, /^https:\/\/shares\.anna\.page\/s\//);
    const init = anna.calls.files.find((c) => c.method === "upload_init");
    assert.equal(init.args.content_type, "text/html");
    assert.equal(init.args.size, pub.bytes);
    const fin = anna.calls.files.find((c) => c.method === "upload_finalize");
    assert.equal(fin.args.size_bytes, pub.bytes);
    const publish = anna.calls.share.find((c) => c.method === "publish");
    assert.equal(publish.args.entry, publish.args.paths[0]);
    assert.match(publish.args.paths[0], /^cards\//);
    assert.match(publish.args.title, /DataBard health report/);
    assert.ok(publish.args.description.length > 0);
  } finally {
    restore();
  }
});

test("publishing before finalizing fails loudly", async () => {
  const anna = fakeAnna();
  const restore = wireFakeFetch(anna);
  try {
    await assert.rejects(
      () => anna.share.publish({ paths: ["cards/never-uploaded/index.html"], entry: "cards/never-uploaded/index.html", title: "x" }),
      /publish before finalize/,
    );
  } finally {
    restore();
  }
});

test("shareErrorMessage maps the host error codes to honest lines", () => {
  assert.match(shareErrorMessage({ code: "share_limit_exceeded" }), /20 published cards/);
  assert.match(shareErrorMessage({ code: "share_not_declared" }), /not enabled/);
  assert.equal(shareErrorMessage({ code: "unrelated" }), null);
});
