// DataBard — Anna App bundle entry. DOM + host wiring only; scoring lives
// in the generated community-health.js, the model layer in reading.js,
// persistence in recovery.js. Rows never leave this file — the model only
// sees reportPayload() output.

import {
  parseCsv,
  analyzeCommunityData,
  verdictFor,
  SAMPLES,
} from "./community-health.js";
import { reportPayload, readReport, TONES, PURPOSES, PURPOSE_LABELS, quotaMessage } from "./reading.js";
import { planRepair, toCsv } from "./repair.js";
import { planReview, maskedReviewPayload, suggest, applyDecisions } from "./groups.js";
import { publishCard, shareErrorMessage } from "./share.js";
import { snapshotOf, diffSnapshots } from "./compare.js";
import {
  readActiveTask,
  writeCheckpoint,
  clearCheckpoint,
  saveReading,
  readLastReading,
  listReadings,
} from "./recovery.js";
import { withTimeout } from "./session.js";
import { drawGauge, drawMeter, icon, scoreDitherColor, clamp01 } from "./dither.js";

const SDK_URL = "/static/anna-apps/_sdk/latest/index.js";
// Localhost test hook: the fake host sets __DATABARD_BOOT_WATCHDOG_MS via
// ?watchdogms= so startup-failure cases do not need real 8s waits.
const bootMs = () => globalThis.__DATABARD_BOOT_WATCHDOG_MS ?? 8_000;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_ROWS = 50_000;

const $ = (id) => document.getElementById(id);
const els = {
  startupPanel: $("startup-panel"),
  startupMessage: $("startup-message"),
  startupRetry: $("btn-startup-retry"),
  startupHelp: $("startup-help"),
  root: $("root"),
  resumeBanner: $("resume-banner"),
  resumeText: $("resume-text"),
  btnResume: $("btn-resume"),
  btnStartOver: $("btn-start-over"),
  btnDiscard: $("btn-discard-checkpoint"),
  screens: {
    input: $("screen-input"),
    run: $("screen-run"),
    result: $("screen-result"),
    error: $("screen-error"),
  },
  csv: $("csv-input"),
  file: $("file-input"),
  samples: $("sample-buttons"),
  inputError: $("input-error"),
  toneStraight: $("tone-straight"),
  toneRoast: $("tone-roast"),
  purposeBtns: [...document.querySelectorAll(".purpose")],
  btnRun: $("btn-run"),
  feed: $("run-feed"),
  gauge: $("score-gauge"),
  scorePill: $("score-pill"),
  scoreDetail: $("score-detail"),
  doc: $("result-doc"),
  btnCopy: $("btn-copy"),
  btnAgain: $("btn-again"),
  btnShare: $("btn-share"),
  shareStatus: $("share-status"),
  historyBlock: $("history-block"),
  historyList: $("history-list"),
  reviewBlock: $("review-block"),
  reviewSummary: $("review-summary"),
  reviewQueue: $("review-queue"),
  btnReviewAcceptAll: $("btn-review-accept-all"),
  btnReviewApply: $("btn-review-apply"),
  reviewStatus: $("review-status"),
  repairBlock: $("repair-block"),
  repairSummary: $("repair-summary"),
  repairChanges: $("repair-changes"),
  btnRepairCopy: $("btn-repair-copy"),
  btnRepairDownload: $("btn-repair-download"),
  repairStatus: $("repair-status"),
  btnCancelRun: $("btn-cancel-run"),
  saveWarn: $("save-warn"),
  btnSaveRetry: $("btn-save-retry"),
  btnReadingRetry: $("btn-reading-retry"),
  lastCard: $("last-reading-card"),
  lastLine: $("last-reading-line"),
  btnLast: $("btn-last-reading"),
  errorMessage: $("error-message"),
  btnErrorRetry: $("btn-error-retry"),
  btnErrorHome: $("btn-error-home"),
};

let anna = null;
let activeRunId = null;
let tone = "straight";
let purpose = null; // required — Run refuses without it
let lastContext = null; // {payload, tone, purpose} for Retry
let currentResult = null; // record for copy
let cleanCsv = null; // cleaned copy of the sheet in this session only
let cleanKey = null; // record.at the cleaned copy belongs to
let lastRecord = null;
let pendingRecord = null;
let shareUrl = null; // the published card URL for the current result, if any
// The review queue lives in this session only — the rows it indexes never
// reach Anna storage, so a closed window loses the queue (the applied change
// log is already saved in the record) and nothing else.
let repairPlan = null; // planRepair output: header + auto-cleaned rows
let review = null; // planReview output over repairPlan.rows
let reviewState = null; // { decisions: { itemId: choice } }
const MAX_QUEUE_SHOWN = 20;

function showScreen(name) {
  for (const [key, el] of Object.entries(els.screens)) el.hidden = key !== name;
}

function showError(message) {
  els.errorMessage.textContent = message;
  showScreen("error");
}

function scoreToneClass(score) {
  return score >= 80 ? "good" : score >= 50 ? "warn" : "bad"; // same thresholds as score-tone.ts
}

function sinceAgo(days) {
  return days <= 0 ? "earlier today" : days === 1 ? "yesterday" : `${days} days ago`;
}

const CHECK_ICON = { pass: "pass", partial: "warning", fail: "fail" };

/** Paint the score gauge once — sweep unless reduced motion. */
function paintGaugeOnce(score) {
  const canvas = els.gauge;
  const c = canvas?.getContext("2d");
  if (!c) return;
  const size = { width: canvas.width, height: canvas.height };
  const opts = { color: scoreDitherColor(score), ticks: [50, 80], max: 100 };
  const target = clamp01(score / 100);
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
    drawGauge(c, size, target, opts);
    return;
  }
  const t0 = performance.now();
  const tick = (now) => {
    const p = Math.min(1, (now - t0) / 900);
    drawGauge(c, size, target * (1 - (1 - p) ** 3), opts);
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/** A dithered completeness meter per column — drawn at rest. */
function meterCanvas(pct) {
  const canvas = document.createElement("canvas");
  canvas.width = 96;
  canvas.height = 8;
  canvas.className = "meter";
  const c = canvas.getContext("2d");
  drawMeter(c, { width: 96, height: 8 }, 1,
    { value: pct, color: scoreDitherColor(pct), max: 100 });
  return canvas;
}

/** Steps render `"column"` names as mono chips. */
function stepNode(text) {
  const li = el("li", "step");
  const parts = text.split(/"([^"]+)"/g);
  parts.forEach((part, i) => {
    if (i % 2 === 1) li.append(el("code", "chip", part));
    else if (part) li.append(document.createTextNode(part));
  });
  return li;
}

// ── startup ─────────────────────────────────────────────────────────────

function startupFail(message) {
  els.startupMessage.textContent = message;
  els.startupRetry.hidden = false;
  els.startupHelp.hidden = false;
}

async function connectHost() {
  const { AnnaAppRuntime } = await import(SDK_URL);
  return withTimeout(AnnaAppRuntime.connect(), bootMs(), "connecting to the host");
}

async function boot() {
  els.startupRetry.hidden = true;
  els.startupHelp.hidden = true;
  els.startupMessage.textContent = "Opening the workbench…";
  try {
    anna = await connectHost();
  } catch {
    startupFail("Could not reach the host.");
    return;
  }

  let task = { status: "none" };
  try {
    task = await withTimeout(readActiveTask(anna), bootMs(), "reading your saved work");
  } catch {
    startupFail("Could not read your saved work.");
    return;
  }

  try { anna.window?.set_title?.({ title: "DataBard" }); } catch { /* cosmetic */ }

  els.startupPanel.hidden = true;
  els.root.hidden = false;
  wire();
  wireEntryPayload();

  if (task.status === "valid") offerResume(task.checkpoint);
  else if (task.status === "corrupt") offerCorrupt();

  showScreen("input");
  refreshLast();
  refreshHistory();
}

function wireEntryPayload() {
  const apply = (p) => {
    if (p && typeof p === "object") {
      if (TONES.includes(p.tone)) setTone(p.tone);
      if (PURPOSES.includes(p.purpose)) setPurpose(p.purpose);
    }
  };
  try {
    if (anna.entryPayload) apply(anna.entryPayload);
    anna.on?.("entry_payload", apply);
  } catch { /* payload wiring is best-effort */ }
}

// ── resume ──────────────────────────────────────────────────────────────

function offerResume(cp) {
  els.resumeText.textContent =
    "A reading was cut off after scoring — the report is kept, resume at the model call?";
  els.btnResume.hidden = false;
  els.btnStartOver.hidden = false;
  els.btnDiscard.hidden = false;
  els.resumeBanner.hidden = false;
  els.btnResume.onclick = () => {
    els.resumeBanner.hidden = true;
    lastContext = { payload: cp.payload, tone: cp.tone, purpose: cp.purpose };
    runReading(cp.payload, cp.tone, cp.purpose);
  };
  els.btnStartOver.onclick = async () => {
    els.resumeBanner.hidden = true;
    await clearCheckpoint(anna).catch(() => {});
  };
  els.btnDiscard.onclick = els.btnStartOver.onclick;
}

function offerCorrupt() {
  els.resumeText.textContent =
    "A saved run could not be read — it has been left untouched; you can discard it.";
  els.btnResume.hidden = true;
  els.btnStartOver.hidden = true;
  els.btnDiscard.hidden = false;
  els.resumeBanner.hidden = false;
  els.btnDiscard.onclick = async () => {
    els.resumeBanner.hidden = true;
    await clearCheckpoint(anna).catch(() => {});
  };
}

// ── input ───────────────────────────────────────────────────────────────

function setTone(t) {
  tone = t;
  els.toneStraight.classList.toggle("on", t === "straight");
  els.toneRoast.classList.toggle("on", t === "roast");
}

function setPurpose(p) {
  purpose = p;
  for (const b of els.purposeBtns) b.classList.toggle("on", b.dataset.purpose === p);
}

function inputError(msg) {
  els.inputError.textContent = msg;
  els.inputError.hidden = !msg;
}

function wire() {
  els.startupRetry.onclick = () => boot();
  els.toneStraight.onclick = () => setTone("straight");
  els.toneRoast.onclick = () => setTone("roast");
  for (const b of els.purposeBtns) b.onclick = () => setPurpose(b.dataset.purpose);
  els.btnAgain.onclick = () => showScreen("input");
  els.btnReadingRetry.onclick = () => {
    if (lastContext) runReading(lastContext.payload, lastContext.tone, lastContext.purpose, lastContext.repair, lastContext.review);
  };
  els.btnCancelRun.onclick = () => { activeRunId = null; showScreen("input"); };
  els.btnSaveRetry.onclick = async () => {
    if (!pendingRecord) return;
    try {
      await saveReading(anna, pendingRecord);
      pendingRecord = null;
      els.saveWarn.hidden = true;
    } catch { /* keep the warning up */ }
  };
  els.btnErrorHome.onclick = () => showScreen("input");
  els.btnErrorRetry.onclick = () => {
    if (lastContext) runReading(lastContext.payload, lastContext.tone, lastContext.purpose, lastContext.repair, lastContext.review);
    else showScreen("input");
  };
  els.btnLast.onclick = () => { if (lastRecord) renderResult(lastRecord, false); };
  els.btnRepairCopy.onclick = copyCleanCsv;
  els.btnRepairDownload.onclick = downloadCleanCsv;
  els.btnReviewAcceptAll.onclick = onAcceptAllSuggestions;
  els.btnReviewApply.onclick = () => onApplyDecisions();
  els.btnShare.onclick = onShare;
  els.btnCopy.onclick = () => {
    if (!currentResult) return;
    navigator.clipboard?.writeText(resultAsText(currentResult)).then(
      () => { els.btnCopy.textContent = "Copied"; setTimeout(() => (els.btnCopy.textContent = "Copy as text"), 1500); },
      () => {},
    );
  };

  els.file.addEventListener("change", async () => {
    inputError("");
    const f = els.file.files?.[0];
    if (!f) return;
    if (f.size > MAX_FILE_BYTES) {
      inputError("That file is over 5 MB — export a smaller sheet.");
      els.file.value = "";
      return;
    }
    const text = await f.text();
    const { rows } = parseCsv(text);
    if (rows.length > MAX_ROWS) {
      inputError(`That sheet has ${rows.length.toLocaleString()} rows — over the 50,000 row limit.`);
      els.file.value = "";
      return;
    }
    els.csv.value = text;
  });

  for (const s of SAMPLES) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "sample-btn";
    b.textContent = s.name;
    b.title = s.blurb;
    b.onclick = () => { els.csv.value = s.csv; inputError(""); };
    els.samples.append(b);
  }

  els.btnRun.onclick = () => {
    inputError("");
    const text = els.csv.value;
    if (!text.trim()) {
      inputError("Paste a sheet or pick a sample first.");
      return;
    }
    const { header, rows } = parseCsv(text);
    if (rows.length > MAX_ROWS) {
      inputError(`That sheet has ${rows.length.toLocaleString()} rows — over the 50,000 row limit.`);
      return;
    }
    if (!purpose) {
      inputError("Pick what the list is for first — the reading is written for that purpose.");
      return;
    }
    const report = analyzeCommunityData(header, rows);
    const payload = reportPayload(report);
    const repair = planRepair(header, rows);
    // The review queue is built over the auto-repaired rows: rows that share
    // an email but disagree, and rows expired past a year — a person decides.
    const dateCols = report.columns.filter((c) => c.kind === "date").map((c) => c.name);
    const rev = planReview(repair.header, repair.rows, dateCols);
    lastContext = { payload, tone, purpose, repair, review: rev, dateCols };
    runReading(payload, tone, purpose, repair, rev);
  };
}

// ── run ─────────────────────────────────────────────────────────────────

async function runReading(payload, runTone, runPurpose, repair = null, rev = null) {
  const runId = `run-${Date.now()}`;
  activeRunId = runId;
  els.feed.replaceChildren();
  feed("scored", `${payload.score} / 100 — ${payload.label}; ${payload.rowCount} rows × ${payload.columnCount} columns`);
  if (repair?.changed) feed("repaired", repair.summary);
  showScreen("run");

  // The cleaned copy lives in this session only — the record carries the
  // change log (counts and column names), never a row. When the sheet has
  // review items, the export waits for the user's confirmations instead of
  // shipping first-occurrence-wins merges.
  repairPlan = repair ?? null;
  review = rev ?? null;
  reviewState = review && review.items.length ? { decisions: {} } : null;
  const pendingReview = Boolean(reviewState);
  cleanCsv = pendingReview ? null : repair?.csv ?? null;
  cleanKey = null;
  const repairSummary = repair
    ? {
        summary: repair.summary,
        changes: repair.changes,
        before: repair.before,
        after: repair.after,
        duplicateCount: repair.duplicateCount,
        reviewExtraRows: repair.reviewExtraRows ?? 0,
        emptyDropped: repair.emptyDropped,
        pendingReview,
      }
    : null;
  if (pendingReview) {
    feed("review", `${review.items.length} record${review.items.length === 1 ? "" : "s"} need your call before export`);
  }

  // Compare with the previous saved check of the same sheet. The diff is
  // computed here; it rides inside the model payload so its numbers may be
  // cited — and audited — like any other report figure. A different sheet
  // yields no diff rather than a meaningless one. The masked review facts
  // ride the same way: the model reasons over labels and day counts, never
  // over a member's values.
  const prev = await readLastReading(anna).catch(() => null);
  const since = prev?.payload
    ? diffSnapshots(snapshotOf(prev.payload, prev.at), snapshotOf(payload))
    : null;
  const masked = pendingReview ? maskedReviewPayload(review) : null;
  const modelPayload = {
    ...payload,
    ...(since ? { sinceLast: since } : {}),
    ...(masked ? { reviewItems: masked } : {}),
  };
  if (since) {
    feed("since", since.changed
      ? `${since.entries.length} change${since.entries.length === 1 ? "" : "s"} since your check ${sinceAgo(since.days)}`
      : `same sheet as your check ${sinceAgo(since.days)} — nothing moved`);
  }

  try {
    await writeCheckpoint(anna, { v: 1, id: runId, stage: "reading", tone: runTone, purpose: runPurpose, payload }).catch(() => {});
    feed("drafting", `asking the model for a reading for ${PURPOSE_LABELS[runPurpose] ?? "this purpose"}`);
    const out = await readReport(anna, modelPayload, runTone, runPurpose);
    if (activeRunId !== runId) return;

    const record = {
      payload,
      reading: out.reading,
      narrated: out.narrated,
      tone: runTone,
      purpose: runPurpose,
      at: Date.now(),
      repair: repairSummary,
      sinceLast: since,
    };
    cleanKey = record.at;
    try {
      await saveReading(anna, record);
      await clearCheckpoint(anna);
      pendingRecord = null;
      els.saveWarn.hidden = true;
    } catch {
      // the result still renders; offer a retry-save under it
      pendingRecord = record;
      els.saveWarn.hidden = false;
    }

    currentResult = record;
    renderResult(record);
    refreshLast();
    refreshHistory();
  } catch (e) {
    if (activeRunId !== runId) return;
    const quota = quotaMessage(e);
    if (quota) {
      // the deterministic report is the honest result — show it with the
      // quota numbers and a Retry instead of an error screen
      const record = { payload, reading: null, narrated: false, tone: runTone, purpose: runPurpose, at: Date.now(), quotaNote: quota, repair: repairSummary, sinceLast: since };
      currentResult = record;
      renderResult(record);
      return;
    }
    showError(`The run failed — ${e?.message ?? "something went wrong"}.`);
  }
}

function feed(tag, text) {
  const row = document.createElement("div");
  row.className = "feed-row";
  const t = document.createElement("span");
  t.className = "kicker";
  t.textContent = tag;
  const s = document.createElement("span");
  s.className = "feed-note";
  s.textContent = text;
  row.append(t, s);
  els.feed.append(row);
}

// ── result ──────────────────────────────────────────────────────────────

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function renderResult(record, live = true) {
  const { payload, reading, narrated } = record;
  // each result starts with a clean share state — a reopened record shares
  // its own card, not the previous one's link
  shareUrl = null;
  els.btnShare.textContent = "Share report";
  els.shareStatus.hidden = true;
  els.btnShare.hidden = !payload;
  els.btnReadingRetry.hidden = !record.quotaNote;
  els.scorePill.textContent = `${payload.score}`;
  els.scorePill.className = `score-num ${scoreToneClass(payload.score)}`;
  els.scoreDetail.textContent = `${payload.label} · ${payload.rowCount} rows × ${payload.columnCount} columns`;
  paintGaugeOnce(payload.score);
  els.doc.replaceChildren();

  // the reading is the hero
  if (narrated && reading) {
    els.doc.append(el("h2", "reading-head", reading.headline));
    if (reading.verdict) {
      // the model's purpose verdict — the call the score alone cannot make
      els.doc.append(el("span", "kicker", `Verdict — ${PURPOSE_LABELS[record.purpose] ?? "this purpose"}`));
      els.doc.append(el("p", "verdict-line", reading.verdict));
    }
    els.doc.append(el("span", "kicker", "What you can say"));
    els.doc.append(el("p", "pull-quote", reading.claim));
    els.doc.append(el("span", "kicker warn", "What goes wrong as-is"));
    els.doc.append(el("p", "risk-line", reading.risk));
    if (reading.priority?.length) {
      // the model's ordering over the report's own checks — a decision,
      // not a narration, and audited against the check list above
      els.doc.append(el("span", "kicker", "Fix in this order"));
      const ol = el("ol", "steps");
      for (const p of reading.priority) {
        const li = el("li", "step");
        li.append(el("code", "chip", p.check), document.createTextNode(` ${p.why}`));
        ol.append(li);
      }
      els.doc.append(ol);
      els.doc.append(el("span", "kicker", "How"));
      const ul = el("ul", "plain");
      for (const st of reading.steps) ul.append(stepNode(st));
      els.doc.append(ul);
    } else {
      els.doc.append(el("span", "kicker", "Fix in this order"));
      const ol = el("ol", "steps");
      for (const st of reading.steps) ol.append(stepNode(st));
      els.doc.append(ol);
    }
  } else {
    els.doc.append(el("h2", "", payload.verdict));
    els.doc.append(el("p", "unnarrated", record.quotaNote ?? "The reading could not be checked against your numbers, so it is not shown."));
  }

  renderSince(record);

  // deterministic checks + columns sit below as the evidence
  els.doc.append(el("hr", "rule"));
  els.doc.append(el("span", "kicker", "Checks"));
  for (const c of payload.checks) {
    const row = el("div", "check-row");
    const ic = el("span", `check-state ${c.state}`);
    ic.append(icon(CHECK_ICON[c.state] ?? "partial", 12));
    row.append(ic);
    const d = el("span", "check-detail");
    d.append(el("span", "", `${c.name} — `), el("span", "", c.detail));
    row.append(d);
    els.doc.append(row);
  }

  if (payload.findings.length || payload.actions.length) {
    els.doc.append(el("hr", "rule"));
    if (payload.findings.length) {
      els.doc.append(el("span", "kicker", "Findings"));
      const ul = el("ul", "plain");
      for (const f of payload.findings) ul.append(el("li", "", f));
      els.doc.append(ul);
    }
    if (payload.actions.length) {
      els.doc.append(el("span", "kicker", "Actions"));
      const ul = el("ul", "plain");
      for (const a of payload.actions) ul.append(el("li", "", a));
      els.doc.append(ul);
    }
  }

  els.doc.append(el("hr", "rule"));
  els.doc.append(el("span", "kicker", `Columns (${payload.columnCount})`));
  const table = el("table", "col-table");
  const thead = el("tr");
  for (const h of ["column", "kind", "filled", "distinct"]) thead.append(el("th", "", h));
  table.append(thead);
  for (const c of payload.columns) {
    const tr = el("tr");
    const fillTd = el("td", "fill-cell");
    fillTd.append(meterCanvas(c.completeness), el("span", "pct", `${c.completeness}%`));
    tr.append(el("td", "col-name", c.name), el("td", "", c.kind), fillTd, el("td", "", String(c.distinct)));
    table.append(tr);
  }
  els.doc.append(table);

  currentResult = record;
  renderReview(record, live);
  renderRepair(record);
  showScreen("result");
}

// ── review queue — resolve, don't just find ──────────────────────────────

/** One-line truncation for in-window comparison cells (the user sees the
 *  real values; the model never does). */
function shortCell(value, max = 60) {
  const s = String(value ?? "").trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s || "—";
}

/** The model's audited decision for an item, or null. */
function modelDecisionFor(record, item) {
  const d = (record?.reading?.decisions ?? []).find((x) => x.item === item.id);
  return d ?? null;
}

function reviewChoiceButtons(item, current, onChange) {
  const wrap = el("div", "review-choices");
  wrap.role = "group";
  wrap.setAttribute("aria-label", `Choice for ${item.id}`);
  const choices = item.kind === "stale"
    ? [["keep", "Keep"], ["drop", "Drop"]]
    : [...item.rows.map((r) => [r.label, `Keep ${r.label}`]), ["both", "Keep both"]];
  for (const [value, label] of choices) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `review-choice${current === value ? " on" : ""}`;
    b.textContent = label;
    b.dataset.choice = value;
    b.onclick = () => {
      reviewState.decisions[item.id] = value;
      for (const other of wrap.children) other.classList.toggle("on", other.dataset.choice === value);
      onChange?.();
    };
    wrap.append(b);
  }
  return wrap;
}

/** The queue: why each record is flagged, the masked facts behind the
 *  suggestion, and the choice the user confirms. Cards show real values —
 *  in-window only; the model only ever saw labels and day counts. */
function renderReview(record, live = true) {
  const items = live ? review?.items ?? [] : [];
  els.reviewBlock.hidden = !items.length;
  els.reviewStatus.hidden = true;
  els.btnReviewApply.hidden = !items.length;
  els.btnReviewAcceptAll.hidden = !items.length;
  if (!items.length) return;

  els.reviewSummary.textContent =
    `${items.length} record${items.length === 1 ? "" : "s"} need your call — nothing is merged until you confirm.`;
  els.reviewQueue.replaceChildren();

  const shown = items.slice(0, MAX_QUEUE_SHOWN);
  for (const item of shown) {
    const card = el("div", "review-card");
    const head = el("p", "review-card-head");
    const s = suggest(item);
    const md = modelDecisionFor(record, item);

    if (item.kind === "duplicate") {
      head.append(
        el("span", "kicker", `Duplicate — same "${item.keyColumn}"`),
        document.createTextNode(
          `These ${item.memberIdx.length} rows share an email but disagree in ${item.differing.length} column${item.differing.length === 1 ? "" : "s"}.`,
        ),
      );
      card.append(head);

      // the differing fields, side by side — real values, this window only
      const table = el("table", "diff-table");
      const thead = el("tr");
      thead.append(el("th", "", "column"));
      for (const r of item.rows) thead.append(el("th", "", r.label));
      table.append(thead);
      for (const col of item.differing) {
        const tr = el("tr");
        tr.append(el("td", "col-name", col));
        for (const r of item.rows) {
          const cells = repairPlan?.rows?.[r.index] ?? [];
          const idx = repairPlan?.header?.indexOf(col) ?? -1;
          const isPick = md ? md.choice === r.label : s.choice === r.label;
          tr.append(el("td", isPick ? "pick" : "", shortCell(cells[idx])));
        }
        table.append(tr);
      }
      card.append(table);
      if (item.memberIdx.length > item.rows.length) {
        card.append(el("p", "review-more",
          `+${item.memberIdx.length - item.rows.length} more row${item.memberIdx.length - item.rows.length === 1 ? "" : "s"} share this email — your choice covers them too.`));
      }
    } else {
      head.append(
        el("span", "kicker", "Expired record"),
        document.createTextNode(
          `The newest date in this row, in "${item.dateColumn}", is ${item.daysOld} days old (${s.rule}).`,
        ),
      );
      card.append(head);
    }

    const why = el("p", "review-why");
    const choice = md?.choice ?? s.choice;
    const reason = md?.why ?? s.rule;
    why.append(
      document.createTextNode("Suggested: "),
      el("strong", "", `${item.kind === "stale" ? choice : `keep ${choice}`}`),
      document.createTextNode(` — ${reason}${md ? " (the model's call for this purpose)" : ""}`),
    );
    card.append(why);

    reviewState.decisions[item.id] = choice;
    card.append(reviewChoiceButtons(item, choice, () => {
      els.reviewStatus.hidden = false;
      els.reviewStatus.textContent = "Choice changed — press Apply to merge.";
    }));
    els.reviewQueue.append(card);
  }

  if (items.length > shown.length) {
    els.reviewQueue.append(el("p", "review-more",
      `+${items.length - shown.length} more — Apply covers them with the same rule.`));
  }
  els.btnReviewApply.textContent = `Apply ${items.length} decision${items.length === 1 ? "" : "s"}`;
}

function onAcceptAllSuggestions() {
  if (!review) return;
  for (const item of review.items) reviewState.decisions[item.id] = suggest(item).choice;
  for (const b of els.reviewQueue.querySelectorAll(".review-choice")) {
    b.classList.remove("on");
  }
  // re-mark the suggested button on each card
  for (const item of review.items.slice(0, MAX_QUEUE_SHOWN)) {
    const card = els.reviewQueue.querySelector(`[aria-label="Choice for ${item.id}"]`);
    const want = reviewState.decisions[item.id];
    for (const b of card?.children ?? []) {
      if (b.dataset?.choice === want) b.classList.add("on");
    }
  }
  els.reviewStatus.hidden = false;
  els.reviewStatus.textContent = "All suggestions accepted — press Apply to merge.";
}

/** Confirm → merge → the cleaned copy unlocks. The applied change log
 *  (with per-decision provenance) is saved back into the record; the rows
 *  themselves still never leave this session. */
async function onApplyDecisions() {
  if (!review || !repairPlan || !currentResult || !reviewState) return;
  const record = currentResult;
  const autoChanges = repairPlan.changes.filter((c) => c.kind !== "review");
  const out = applyDecisions(review, repairPlan.rows, reviewState.decisions, autoChanges);
  cleanCsv = toCsv(repairPlan.header, out.rows);
  cleanKey = record.at;

  const afterCells = out.rows.reduce((n, r) => n + r.filter((c) => c !== "").length, 0);
  const decisionSummary = out.removed > 0
    ? `${out.confirmed} confirmed decision${out.confirmed === 1 ? "" : "s"} · ${repairPlan.before.rows} → ${out.rows.length} rows`
    : "All records kept — no rows removed";
  record.repair = {
    ...record.repair,
    summary: decisionSummary,
    changes: out.changes,
    after: { rows: out.rows.length, filledCells: afterCells },
    pendingReview: false,
  };

  els.reviewQueue.replaceChildren();
  els.reviewQueue.append(el("p", "review-more",
    `Applied — ${out.confirmed} decision${out.confirmed === 1 ? "" : "s"} confirmed, ${out.removed} row${out.removed === 1 ? "" : "s"} removed.`));
  els.btnReviewApply.hidden = true;
  els.btnReviewAcceptAll.hidden = true;
  els.reviewStatus.hidden = true;

  renderRepair(record);
  // keep the saved record in step with what was actually applied
  try {
    await saveReading(anna, record);
    els.saveWarn.hidden = true;
  } catch {
    pendingRecord = record;
    els.saveWarn.hidden = false;
  }
}

/** The since-last-check strip: a deterministic diff of this run against the
 *  previous saved check of the same sheet. Absent for a first run or a
 *  different sheet — a diff across two different lists would be a lie. */
function renderSince(record) {
  const since = record?.sinceLast;
  if (!since) return;
  els.doc.append(el("hr", "rule"));
  els.doc.append(el("span", "kicker", `Since your last check · ${sinceAgo(since.days)}`));
  if (!since.changed) {
    els.doc.append(el("p", "unnarrated", "Same sheet — nothing moved."));
    return;
  }
  const ul = el("ul", "since-list");
  for (const e of since.entries) {
    const li = el("li", "since-row");
    li.append(
      el("span", "since-label", e.label),
      el("span", `since-delta ${e.good ? "good" : "bad"}`, `${e.from} → ${e.to}`),
    );
    ul.append(li);
  }
  els.doc.append(ul);
}

/** The cleaned-copy block: the change log always shows; copy/download only
 *  when this session still holds the cleaned file (rows are never stored).
 *  With review items pending, the export waits for confirmation. */
function renderRepair(record) {
  const r = record?.repair;
  els.repairBlock.hidden = !r;
  els.repairStatus.hidden = true;
  if (!r) return;
  els.repairSummary.textContent = r.summary;
  els.repairChanges.replaceChildren();
  for (const c of r.changes ?? []) els.repairChanges.append(el("li", "", c.text));
  const canSave = Boolean(cleanCsv) && cleanKey === record.at;
  els.btnRepairCopy.hidden = !canSave;
  els.btnRepairDownload.hidden = !canSave;
  if (!canSave && r.pendingReview) {
    els.repairChanges.append(el("li", "", "The cleaned copy unlocks once you apply the decisions above."));
  }
}

function repairStatus(msg) {
  els.repairStatus.textContent = msg;
  els.repairStatus.hidden = !msg;
}

async function copyCleanCsv() {
  if (!cleanCsv) return;
  try {
    await navigator.clipboard.writeText(cleanCsv);
    repairStatus("Cleaned CSV copied.");
  } catch {
    // clipboard needs permission in some iframes — fall back to a selection
    const ta = document.createElement("textarea");
    ta.value = cleanCsv;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand?.("copy");
    ta.remove();
    repairStatus(ok ? "Cleaned CSV copied." : "Copy is blocked here — use Download.");
  }
}

function downloadCleanCsv() {
  if (!cleanCsv) return;
  try {
    const url = URL.createObjectURL(new Blob([cleanCsv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "databard-cleaned.csv";
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    repairStatus("Cleaned CSV downloaded.");
  } catch {
    repairStatus("Download is blocked here — use Copy.");
  }
}

function resultAsText(record) {
  const { payload, reading, narrated } = record;
  const lines = [
    `DataBard health report — ${payload.score}/100 (${payload.label})`,
    `${payload.rowCount} rows × ${payload.columnCount} columns`,
    "",
    payload.verdict,
    "",
    "CHECKS",
    ...payload.checks.map((c) => `[${c.state}] ${c.name} — ${c.detail}`),
    "",
    "READING",
  ];
  if (narrated && reading) {
    lines.push(reading.headline, "");
    if (reading.verdict) {
      lines.push(`Verdict — ${PURPOSE_LABELS[record.purpose] ?? "this purpose"}:`, reading.verdict, "");
    }
    lines.push(
      "What you can say:", reading.claim, "",
      "What goes wrong as-is:", reading.risk, "",
    );
    if (reading.priority?.length) {
      lines.push("Fix in this order:", ...reading.priority.map((p, i) => `${i + 1}. ${p.check} — ${p.why}`), "");
    }
    lines.push("How:", ...reading.steps.map((s, i) => `${i + 1}. ${s}`));
  } else {
    lines.push("The reading could not be checked against the numbers, so it is not shown.");
  }
  if (record.sinceLast) {
    lines.push("", `SINCE YOUR LAST CHECK (${sinceAgo(record.sinceLast.days)})`);
    if (record.sinceLast.changed) {
      lines.push(...record.sinceLast.entries.map((e) => `- ${e.label}: ${e.from} → ${e.to}`));
    } else {
      lines.push("Same sheet — nothing moved.");
    }
  }
  if (record.repair?.changed) {
    lines.push("", "CLEANED COPY", record.repair.summary, ...record.repair.changes.map((c) => `- ${c.text}`));
  }
  if (payload.findings.length) lines.push("", "FINDINGS", ...payload.findings.map((f) => `- ${f}`));
  if (payload.actions.length) lines.push("", "ACTIONS", ...payload.actions.map((a) => `- ${a}`));
  return lines.join("\n");
}

async function refreshLast() {
  try {
    const record = await readLastReading(anna);
    if (record?.payload) {
      lastRecord = record;
      els.lastLine.textContent = `${record.reading?.verdict ?? record.payload.verdict} — score ${record.payload.score}`;
      els.lastCard.hidden = false;
      return;
    }
  } catch { /* none */ }
  els.lastCard.hidden = true;
}

/** The earlier-checks history — newest first, the latest one is already the
 *  "Last reading" card above it, so this renders the tail. A broken or
 *  missing history never blocks the app. */
async function refreshHistory() {
  try {
    const records = await listReadings(anna, 6);
    const tail = records.slice(1); // the newest is the Last-reading card
    els.historyBlock.hidden = tail.length === 0;
    if (!tail.length) return;
    els.historyList.replaceChildren();
    for (const record of tail) {
      const days = Math.max(0, Math.round((Date.now() - (record.at ?? 0)) / 86_400_000));
      const li = el("button", "history-row");
      li.type = "button";
      li.append(
        el("span", `history-score ${scoreToneClass(record.payload.score)}`, String(record.payload.score)),
        el("span", "history-verdict", record.reading?.verdict ?? record.payload.verdict ?? ""),
        el("span", "history-when", days === 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`),
      );
      li.onclick = () => renderResult(record, false);
      els.historyList.append(li);
    }
  } catch {
    els.historyBlock.hidden = true;
  }
}

// ── share — publish the reading as a public, account-free card ───────────

async function onShare() {
  if (!currentResult) return;
  if (shareUrl) {
    // second press copies the published link
    try {
      await navigator.clipboard?.writeText(shareUrl);
      els.shareStatus.textContent = `Link copied: ${shareUrl}`;
    } catch {
      els.shareStatus.textContent = `Copy is blocked here — the link: ${shareUrl}`;
    }
    return;
  }
  els.shareStatus.hidden = false;
  els.shareStatus.textContent = "Publishing the card — the score, the checks and the change log, never a row…";
  els.btnShare.disabled = true;
  try {
    const pub = await publishCard(anna, currentResult);
    shareUrl = pub.url;
    els.btnShare.textContent = "Copy link";
    els.shareStatus.textContent =
      `Public link — anyone can open it, no account needed: ${pub.url} · the card carries no member data.`;
  } catch (e) {
    const msg = shareErrorMessage(e) ?? `Sharing failed — ${e?.message ?? "something went wrong"}.`;
    els.shareStatus.textContent = msg;
  } finally {
    els.btnShare.disabled = false;
  }
}

boot();
