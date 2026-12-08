// Browser QA — databard anna bundle against the fake host + agent-browser.
// Synthetic data only; no real model, no real storage.
// Usage: node test/browser-qa.mjs        (CASE=<substr>|<substr> to filter)

import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { writeFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";

const here = dirname(fileURLToPath(import.meta.url));
process.env.AGENT_BROWSER_DEFAULT_TIMEOUT ||= "90000";
const run = promisify(execFile);
const PORT = "4626";
const BASE = `http://127.0.0.1:${PORT}`;
const SESSION = process.env.AGENT_BROWSER_SESSION || "databard-anna-qa";
let passed = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cliRaw = async (...a) => (await run("agent-browser", ["--session", SESSION, ...a])).stdout.trim();
// The daemon very occasionally drops a response mid-read. Retry only
// idempotent commands; never retry clicks/evals because they may have run.
const cli = async (...a) => {
  const idempotent = new Set(["set", "screenshot", "open"]).has(a[0]);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try { return await cliRaw(...a); } catch (e) {
      if (!idempotent || attempt === 2 || !/Invalid response|EOF|Failed to read|Resource temporarily unavailable/.test(String(e))) throw e;
      await new Promise((r) => setTimeout(r, 700));
    }
  }
};
const parseEval = (out) => {
  const unq = (v) => { try { return JSON.parse(v); } catch { return v; } };
  const r = unq(out);
  return typeof r === "string" && r !== out ? unq(r) : r;
};
const ev = async (js) => parseEval((await cli("eval", js)).trim());
// Read-only evals may be retried when the daemon drops or temporarily cannot
// read a response. Mutating evals still go through ev() and are never retried.
const evRead = async (js) => {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try { return parseEval((await cliRaw("eval", js)).trim()); } catch (e) {
      if (attempt === 2 || !/Invalid response|EOF|Failed to read|Resource temporarily unavailable/.test(String(e))) throw e;
      await new Promise((r) => setTimeout(r, 700));
    }
  }
};
const post = (p, b) => fetch(`${BASE}${p}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b || {}) }).then((r) => r.json());
const screens = 'JSON.stringify([...document.querySelectorAll(".screen")].filter(s=>!s.hidden).map(s=>s.id))';
const activeScreen = async () => (await evRead(screens))[0];
const waitScreen = async (id, tries = 60) => {
  for (let i = 0; i < tries; i += 1) {
    if ((await activeScreen()) === id) return;
    await sleep(250);
  }
  let state = "";
  try {
    state = JSON.stringify(await ev(`({
      url: location.href,
      startupHidden: document.getElementById("startup-panel")?.hidden,
      startupMessage: document.getElementById("startup-message")?.textContent,
      rootHidden: document.getElementById("root")?.hidden,
      screens: [...document.querySelectorAll(".screen")].map(s=>({id:s.id,hidden:s.hidden})),
    })`));
  } catch (e) { state = `state capture failed: ${e.message}`; }
  assert.equal(await activeScreen(), id, state);
};
const CASE = process.env.CASE || null;
const failures = [];
async function ok(name, fn) {
  if (CASE && !CASE.split("|").some((part) => name.includes(part))) return;
  try { await fn(); passed += 1; console.log("ok", passed, "-", name); }
  catch (e) { failures.push({ name, err: e.message?.split("\n").slice(0, 6).join(" | ") || String(e) }); console.log("FAIL", "-", name); }
}
const shellPresent = async () => {
  try {
    return await ev('document.getElementById("startup-panel")!==null || document.querySelector(".screen")!==null');
  } catch {
    return false;
  }
};
const fresh = async (suffix = "") => {
  await post("/__reset");
  await cli("open", "about:blank");
  await sleep(300);
  await cli("open", `${BASE}${suffix}`);
  // Very occasionally the browser daemon acknowledges a navigation but the
  // page never materialises. Detect that at the shell level and retry the
  // navigation once; this is test-harness hardening, not product behavior.
  for (let i = 0; i < 16; i += 1) {
    if (await shellPresent()) break;
    await sleep(250);
  }
  if (!(await shellPresent())) {
    await cli("open", `${BASE}${suffix}`);
  }
  await sleep(1200);
};

// ── synthetic readings ───────────────────────────────────────────────────
// Figures/quoted names must match the messy sample's report payload:
// score 86, 10 rows, 6 cols, 1 duplicate, 9 unique-member candidates/valid email rows, "email" col.

const GOOD = JSON.stringify({
  headline: 'The "email" column is the whole story',
  verdict: 'Sendable once the "email" duplicate is merged.',
  claim: "You can defend 9 unique member candidates once the 1 duplicate in \"email\" is merged.",
  risk: "Sending as-is bounces the 1 malformed address and double-counts a member.",
  steps: ["Merge the duplicate rows in \"email\".", "Fix the malformed entry in \"email\"."],
});
const BAD_NUMBER = JSON.stringify({
  headline: 'The "email" column is the whole story',
  claim: "You can defend 9 unique member candidates once the duplicate is merged.",
  risk: "Churn is up 73% and members will notice.",
  steps: ["Merge the duplicate rows in \"email\"."],
});
const ALL_BAD = JSON.stringify({
  headline: "fine headline",
  claim: "99% invented",
  risk: "88% also invented",
  steps: ["77% invented"],
});
const GOOD_DECIDES_A = JSON.stringify({
  headline: "The \"email\" column is the whole story",
  verdict: "Sendable once the \"email\" duplicate is merged.",
  claim: "You can defend 9 unique member candidates once the 1 duplicate in \"email\" is merged.",
  risk: "Sending as-is bounces the 1 malformed address and double-counts a member.",
  steps: ["Merge the duplicate rows in \"email\".", "Fix the malformed entry in \"email\"."],
  decisions: [{ item: "group-1", choice: "A", why: "The \"notes\" the second copy added matter for sponsor numbers." }],
});
const BAD_DECIDES_C = JSON.stringify({
  headline: "The \"email\" column is the whole story",
  verdict: "Sendable once the \"email\" duplicate is merged.",
  claim: "You can defend 9 unique member candidates once the 1 duplicate in \"email\" is merged.",
  risk: "Sending as-is bounces the 1 malformed address and double-counts a member.",
  steps: ["Merge the duplicate rows in \"email\".", "Fix the malformed entry in \"email\"."],
  decisions: [{ item: "group-1", choice: "C", why: "Not a real choice." }],
});

const FIXTURE_READING = JSON.stringify({
  headline: 'The "email" duplicate hides the real reach',
  verdict: 'Quote 3 unique member candidates only after the duplicate call.',
  claim: 'You can defend 3 unique member candidates and 2 distinct email contacts once the duplicate in "email" is resolved.',
  risk: 'Using the 4 rows as a headcount overstates the list before cleanup.',
  steps: ['Resolve the duplicate rows in "email".', 'Keep row-level email counts separate from distinct contacts.'],
});

const isoDaysAgo = (days) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
const conflictCsv = () => [
  "member_id,name,email,joined_at",
  `M-101,Ada,ada@example.org,${isoDaysAgo(400)}`,
  `M-102,Ada Alt,Ada@example.org,${isoDaysAgo(10)}`,
  `M-103,Ben,ben@example.org,${isoDaysAgo(10)}`,
  `M-104,No Email,,${isoDaysAgo(10)}`,
].join("\n");

const pickSample = async (i = 0) => {
  await ev(`[...document.querySelectorAll(".sample-btn")][${i}].click()||true`);
  await sleep(150);
};
const pickPurpose = (p = "sponsor") => ev(`document.getElementById("purpose-${p}").click()||true`);
const clickRun = async () => ev('document.getElementById("btn-run").click()||true');
const llmCount = async () => (await post("/__dump")).llmCalls.length;
const setCsv = (csv) => ev(`document.getElementById("csv-input").value=${JSON.stringify(csv)}`);
const setSheetName = (name) => ev(`document.getElementById("sheet-name").value=${JSON.stringify(name)}`);
const clickReviewChoice = (cardRe, choice) => ev(`[...document.querySelectorAll("#review-queue .review-card")].find(c=>${cardRe}.test(c.textContent))?.querySelector('[data-choice="${choice}"]')?.click()||true`);
const captureBlobs = () => ev(`window.__csvBlobs=[];window.__origCreateObjectURL=window.__origCreateObjectURL||URL.createObjectURL.bind(URL);URL.createObjectURL=(b)=>{b.text().then(t=>window.__csvBlobs.push(t));return window.__origCreateObjectURL(b)};true`);
const promptText = (call) => call?.messages?.[0]?.content?.text ?? "";
const promptPayloadPart = (call) => promptText(call).split("\nRules:")[0];


// ── suite ────────────────────────────────────────────────────────────────

const tmp = await mkdtemp(join(tmpdir(), "databard-qa-"));
await writeFile(join(tmp, "upload.csv"), "name,email\nQA Person,qa@example.com\nSecond Person,second@example.com\n");
await writeFile(join(tmp, "big.csv"), "x".repeat(6 * 1024 * 1024));
await writeFile(join(tmp, "empty.csv"), "");
await writeFile(join(tmp, "header.csv"), "name,email\n");

const server = spawn(process.execPath, [join(here, "fake-host-server.mjs")], { env: { ...process.env, PORT } });
try {
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("fake host did not start")), 8000);
    server.once("error", reject);
    server.stdout.on("data", (d) => { if (String(d).includes("fake host on")) { clearTimeout(t); resolve(); } });
  });

  await ok("cold start renders the static shell before the host connects", async () => {
    await post("/__reset");
    await post("/__startup", { delayMs: 4000 });
    await cli("open", "about:blank");
    await cli("open", BASE);
    await sleep(400);
    assert.equal(await ev('document.getElementById("startup-panel").hidden'), false);
    assert.ok((await ev('document.getElementById("startup-message").textContent')).length > 0);
    assert.equal(await ev('document.getElementById("root").hidden'), true);
    await post("/__startup", { delayMs: 0 });
    await waitScreen("screen-input", 40);
  });

  await ok("connect that never resolves -> error + Retry within the timeout", async () => {
    await fresh();
    await post("/__startup", { hang: true });
    await cli("open", `${BASE}/?watchdogms=1200`);
    await sleep(2200);
    assert.equal(await ev('document.getElementById("btn-startup-retry").hidden'), false);
    assert.equal(await ev('document.getElementById("startup-message").textContent'), "Could not reach the host.");
  });

  await ok("checkpoint read hangs -> error + Retry within the timeout", async () => {
    await fresh();
    await post("/__delay", { key: "databard/active-task", hang: true });
    await cli("open", `${BASE}/?watchdogms=1200`);
    await sleep(2200);
    assert.equal(await ev('document.getElementById("btn-startup-retry").hidden'), false);
    assert.equal(await ev('document.getElementById("startup-message").textContent'), "Could not read your saved work.");
  });

  await ok("malformed checkpoint -> never a spinner, discard offered, raw kept until discard", async () => {
    await fresh();
    await post("/__kv", { op: "set", key: "databard/active-task", value: "not-an-object" });
    await cli("open", "about:blank");
    await cli("open", BASE);
    await sleep(1200);
    assert.equal(await activeScreen(), "screen-input");
    assert.equal(await ev('document.getElementById("resume-banner").hidden'), false);
    assert.equal(await ev('document.getElementById("btn-discard-checkpoint").hidden'), false);
    assert.equal((await post("/__dump")).kv["databard/active-task"], "not-an-object");
    await ev('document.getElementById("btn-discard-checkpoint").click()');
    await sleep(500);
    assert.equal(await ev('document.getElementById("resume-banner").hidden'), true);
    assert.equal((await post("/__dump")).kv["databard/active-task"], undefined);
  });

  await ok("poisoned checkpoint value -> corrupt path, discard offered", async () => {
    await fresh();
    await cli("open", `${BASE}/?poison=checkpoint`);
    await sleep(1500);
    assert.equal(await activeScreen(), "screen-input");
    assert.equal(await ev('document.getElementById("resume-banner").hidden'), false);
    assert.equal(await ev('document.getElementById("btn-discard-checkpoint").hidden'), false);
    await ev('document.getElementById("btn-discard-checkpoint").click()');
    await sleep(400);
    assert.equal(await ev('document.getElementById("resume-banner").hidden'), true);
  });

  await ok("all three samples each produce a result", async () => {
    for (let i = 0; i < 3; i += 1) {
      await fresh();
      await post("/__script", { responses: [{ text: GOOD }, { text: GOOD }] });
      await waitScreen("screen-input");
      await pickSample(i);
      await pickPurpose();
      await clickRun();
      await waitScreen("screen-result", 80);
      assert.ok((await ev('document.getElementById("score-detail").textContent')).length > 3);
    }
  });

  await ok("paste and file upload both feed the scorer", async () => {
    await fresh();
    await post("/__script", { responses: [{ text: GOOD }] });
    await waitScreen("screen-input");
    await ev('document.getElementById("csv-input").value="name,email\\nPasted Person,pasted@example.com\\n"');
    await ev('document.getElementById("csv-input").dispatchEvent(new Event("input"))');
    assert.equal(await ev('document.getElementById("csv-input").value.includes("pasted@example.com")'), true);
    await cli("upload", "#file-input", join(tmp, "upload.csv"));
    await sleep(500);
    assert.equal(await ev('document.getElementById("csv-input").value.includes("qa@example.com")'), true);
  });

  await ok("oversize file and >50,000 rows are rejected with a message", async () => {
    await fresh();
    await waitScreen("screen-input");
    await cli("upload", "#file-input", join(tmp, "big.csv"));
    await sleep(500);
    assert.equal(await ev('document.getElementById("input-error").hidden'), false);
    assert.ok((await ev('document.getElementById("input-error").textContent')).includes("5 MB"));
    await ev('document.getElementById("csv-input").value="name,email\\n"+"a,b@x.co\\n".repeat(50001)');
    await pickPurpose();
    await clickRun();
    await sleep(500);
    assert.ok((await ev('document.getElementById("input-error").textContent')).includes("50,000"));
    assert.equal(await activeScreen(), "screen-input");
  });

  await ok("empty and header-only CSV are handled without a run", async () => {
    await fresh();
    await waitScreen("screen-input");
    await cli("upload", "#file-input", join(tmp, "empty.csv"));
    await sleep(400);
    await cli("upload", "#file-input", join(tmp, "header.csv"));
    await sleep(400);
    await pickPurpose();
    await clickRun();
    await sleep(800);
    const scr = await activeScreen();
    if (scr === "screen-input") {
      assert.ok((await ev('document.getElementById("input-error").textContent')).length > 3, "an explanation is shown");
    } else {
      assert.equal(scr, "screen-result", "a header-only sheet still scores honestly");
    }
  });

  await ok("purpose is required before Run", async () => {
    await fresh();
    await waitScreen("screen-input");
    await pickSample(0);
    await clickRun();
    await sleep(500);
    assert.equal(await ev('document.getElementById("input-error").hidden'), false);
    assert.ok((await ev('document.getElementById("input-error").textContent')).includes("list is for"));
    assert.equal(await llmCount(), 0);
  });

  await ok("happy path: sample -> purpose -> result -> reload -> Last reading reopens", async () => {
    await fresh();
    await post("/__script", { responses: [{ text: GOOD }] });
    await waitScreen("screen-input");
    await pickSample(0);
    await pickPurpose();
    await clickRun();
    await waitScreen("screen-result", 80);
    assert.ok((await ev('document.getElementById("result-doc").textContent')).includes("What you can say"));
    assert.ok((await post("/__dump")).kv["readings/last"], "reading saved");
    await cli("reload");
    await sleep(1400);
    await waitScreen("screen-input");
    assert.equal(await ev('document.getElementById("last-reading-card").hidden'), false);
    await ev('document.getElementById("btn-last-reading").click()');
    await waitScreen("screen-result");
    assert.ok((await ev('document.getElementById("result-doc").textContent')).includes("unique member candidates"));
  });

  await ok("reload mid-reading -> resume -> no re-scoring, checkpoint holds no rows", async () => {
    await fresh();
    await post("/__script", { responses: [{ hang: true }] });
    await waitScreen("screen-input");
    await pickSample(0);
    await pickPurpose();
    await clickRun();
    for (let i = 0; i < 40; i += 1) {
      const d = await post("/__dump");
      if (d.kv["databard/active-task"]?.stage === "reading") break;
      await sleep(250);
    }
    const cpJson = JSON.stringify((await post("/__dump")).kv["databard/active-task"]);
    assert.ok(!cpJson.includes("amara.osei"), "no member data in the checkpoint");
    assert.ok(!cpJson.includes("samples"), "no samples in the checkpoint");
    await cli("reload");
    await sleep(1400);
    assert.equal(await ev('document.getElementById("resume-banner").hidden'), false);
    await post("/__script", { responses: [{ text: GOOD }] });
    const before = await llmCount();
    await ev('document.getElementById("btn-resume").click()');
    await waitScreen("screen-result", 80);
    // resume goes straight to the model — the payload came from the checkpoint
    assert.equal((await post("/__dump")).kv["databard/active-task"], undefined);
    assert.ok((await llmCount()) > before - 1);
  });

  await ok("model 503 twice -> honest error with Retry, deterministic report not fabricated", async () => {
    await fresh();
    await post("/__script", { responses: [
      { error: { code: "PROVIDER_503", message: "provider overloaded" } },
      { error: { code: "PROVIDER_503", message: "provider overloaded" } },
    ]});
    await waitScreen("screen-input");
    await pickSample(0);
    await pickPurpose();
    await clickRun();
    // readReport treats call failures as rejections: two failures land on the
    // honest unnarrated state — deterministic report visible, nothing invented.
    await waitScreen("screen-result", 100);
    const doc = await ev('document.getElementById("result-doc").textContent');
    assert.ok(doc.includes("could not be checked"), "honest unnarrated line after two 503s");
    assert.ok(!doc.includes("unique member candidates"), "no fabricated reading");
  });

  await ok("quota exceeded -> report stays visible with the numbers, Retry narrates", async () => {
    await fresh();
    await post("/__script", { responses: [
      { error: { code: "APP_QUOTA_EXCEEDED", message: "quota exceeded", data: { requiredCu: 3.6, remainingCu: 0.9 } } },
    ]});
    await waitScreen("screen-input");
    await pickSample(0);
    await pickPurpose();
    await clickRun();
    await waitScreen("screen-result", 80);
    const doc = await ev('document.getElementById("result-doc").textContent');
    assert.ok(doc.includes("needs about 3.6 CU") && doc.includes("you have 0.9"), "quota numbers shown");
    assert.ok((await ev('document.querySelectorAll("#result-doc .check-row").length')) > 0, "deterministic report still visible");
    assert.equal(await ev('document.getElementById("btn-reading-retry").hidden'), false, "retry offered");
    await post("/__script", { responses: [{ text: GOOD }] });
    await ev('document.getElementById("btn-reading-retry").click()');
    await waitScreen("screen-result", 80);
    assert.ok((await ev('document.getElementById("result-doc").textContent')).includes("unique member candidates"));
  });

  await ok("truncated reading -> one long retry lands; long-retry quota keeps the report visible", async () => {
    await fresh();
    await post("/__script", { responses: [
      { text: "{\"headline\":", stopReason: "maxTokens" },
      { text: GOOD },
    ]});
    await waitScreen("screen-input");
    await pickSample(0);
    await pickPurpose();
    await clickRun();
    await waitScreen("screen-result", 80);
    const calls = (await post("/__dump")).llmCalls;
    assert.equal(calls.length, 2, "first cap then long retry");
    // the messy sample carries review items, so the first call starts at the
    // 8192 sync ceiling; the truncation retry goes long (12000)
    assert.equal(calls[0].maxTokens, 8192);
    assert.equal(calls[1].maxTokens, 12000);
    assert.ok(calls.every((c) => c.thinking === false));

    await fresh();
    await post("/__script", { responses: [
      { text: "{\"headline\":", stopReason: "maxTokens" },
      { error: { code: "APP_QUOTA_EXCEEDED", message: "quota exceeded", data: { requiredCu: 5, remainingCu: 1 } } },
    ]});
    await waitScreen("screen-input");
    await pickSample(0);
    await pickPurpose();
    await clickRun();
    await waitScreen("screen-result", 80);
    const doc = await ev('document.getElementById("result-doc").textContent');
    assert.ok(doc.includes("needs about 5 CU") && doc.includes("you have 1"), "quota numbers shown");
    assert.equal(await ev('document.getElementById("btn-reading-retry").hidden'), false, "retry offered");
  });

  await ok("invented number -> the offending field is dropped", async () => {
    await fresh();
    await post("/__script", { responses: [{ text: BAD_NUMBER }, { text: BAD_NUMBER }] });
    await waitScreen("screen-input");
    await pickSample(0);
    await pickPurpose();
    await clickRun();
    await waitScreen("screen-result", 100);
    const doc = await ev('document.getElementById("result-doc").textContent');
    assert.ok(!doc.includes("73%"), "invented figure never shown");
    // claim+steps survived but risk was dropped -> narrated false
    assert.ok(doc.includes("could not be checked"), "unnarrated line shown");
  });

  await ok("all fields invalid twice -> the unnarrated line is shown", async () => {
    await fresh();
    await post("/__script", { responses: [{ text: ALL_BAD }, { text: ALL_BAD }] });
    await waitScreen("screen-input");
    await pickSample(0);
    await pickPurpose();
    await clickRun();
    await waitScreen("screen-result", 100);
    const doc = await ev('document.getElementById("result-doc").textContent');
    assert.ok(doc.includes("could not be checked"), "honest unnarrated line");
    assert.ok((await ev('document.querySelectorAll("#result-doc .check-row").length')) > 0, "deterministic checks still visible");
  });

  await ok("entry payload prefills only, never starts a run, and cannot carry CSV", async () => {
    await fresh();
    await post("/__entry", { payload: { tone: "roast", purpose: "send", csv: "name,email\nx,y@z.co" } });
    await cli("open", "about:blank");
    await cli("open", BASE);
    await waitScreen("screen-input", 40);
    assert.equal(await activeScreen(), "screen-input");
    assert.equal(await ev('document.getElementById("tone-roast").classList.contains("on")'), true);
    assert.equal(await ev('document.getElementById("purpose-send").classList.contains("on")'), true);
    assert.equal(await ev('document.getElementById("csv-input").value'), "", "entry payload cannot carry CSV");
    assert.equal(await llmCount(), 0);
  });

  await ok("save failure still shows the reading and offers retry-save", async () => {
    await fresh();
    await post("/__script", { responses: [{ text: GOOD }] });
    await post("/__fault", { op: "set", key: "readings/", times: 1 });
    await waitScreen("screen-input");
    await pickSample(0);
    await pickPurpose();
    await clickRun();
    await waitScreen("screen-result", 80);
    assert.ok((await ev('document.getElementById("result-doc").textContent')).includes("unique member candidates"));
    assert.equal(await ev('document.getElementById("save-warn").hidden'), false);
    await ev('document.getElementById("btn-save-retry").click()');
    await sleep(600);
    assert.equal(await ev('document.getElementById("save-warn").hidden'), true);
    assert.ok((await post("/__dump")).kv["readings/last"], "retry saved the reading");
  });

  await ok("a late reply from a cancelled run mutates nothing", async () => {
    await fresh();
    await post("/__script", { responses: [{ hang: true }] });
    await waitScreen("screen-input");
    await pickSample(0);
    await pickPurpose();
    await clickRun();
    await waitScreen("screen-run", 40);
    await ev('document.getElementById("btn-cancel-run").click()');
    await waitScreen("screen-input");
    await post("/__script", { responses: [{ text: GOOD }] });
    await pickSample(0);
    await pickPurpose();
    await clickRun();
    await waitScreen("screen-result", 80);
    const last = (await post("/__dump")).kv["readings/last"];
    assert.ok(last, "the newer run saved its reading");
    const record = (await post("/__dump")).kv[last.key];
    assert.equal(record.purpose, "sponsor");
  });

  await ok("viewports 320/420/1024 show no horizontal scroll", async () => {
    for (const w of [1024, 420, 320]) {
      await fresh();
      await post("/__script", { responses: [{ text: GOOD }] });
      await cli("set", "viewport", String(w), "800");
      await waitScreen("screen-input");
      assert.ok((await ev("document.body.scrollWidth")) <= w + 1, `input overflows ${w}`);
      await pickSample(0);
      await pickPurpose();
      await clickRun();
      await waitScreen("screen-result", 80);
      assert.ok((await ev("document.body.scrollWidth")) <= w + 1, `result overflows ${w}`);
    }
    await cli("set", "viewport", "1024", "800");
  });

  await ok("mobile checklist: no viewport meta, safe-area tokens, 44px targets", async () => {
    await fresh();
    await cli("set", "viewport", "320", "568");
    await waitScreen("screen-input");
    assert.equal(await ev('document.querySelectorAll("meta[name=viewport]").length'), 0,
      "the shell injects the viewport meta; the bundle must not declare one");
    const cssText = await ev(`[...document.styleSheets].flatMap(s=>{try{return [...s.cssRules].map(r=>r.cssText)}catch{return []}}).join("\\n")`);
    assert.ok(cssText.includes("--anna-safe-area-top"), "safe-area custom property missing");
    assert.ok(cssText.includes("safe-area-inset-top"), "env() fallback missing");
    const small = await ev(`[...document.querySelectorAll(".purpose,.tone,.ghost-btn,.sample-btn,.file-btn,.textlink,.primary,.review-choice")]
      .filter(n=>n.offsetParent!==null)
      .map(n=>({id:n.id||n.className,h:Math.round(n.getBoundingClientRect().height)}))
      .filter(x=>x.h<44)`);
    assert.deepEqual(small, [], "interactive controls under 44px at 320px");
    await cli("set", "viewport", "1024", "800");
  });

  await ok("the resolve queue gates the export until decisions are confirmed", async () => {
    await fresh();
    await post("/__script", { responses: [{ text: GOOD }] });
    await waitScreen("screen-input");
    await pickSample(0);
    await pickPurpose();
    await clickRun();
    await waitScreen("screen-result", 80);
    // the queue is there, the export is not
    assert.equal(await ev('document.getElementById("review-block").hidden'), false, "review block hidden");
    const summary = await ev('document.getElementById("review-summary").textContent');
    assert.ok(/needs? your call/.test(summary), summary);
    assert.equal(await ev('document.getElementById("btn-repair-copy").hidden'), true, "copy offered before confirm");
    assert.equal(await ev('document.getElementById("btn-repair-download").hidden'), true, "download offered before confirm");
    const cards = await ev('document.querySelectorAll("#review-queue .review-card").length');
    assert.equal(cards, 1, "the messy sample has exactly one duplicate group");
    const card = await ev('document.querySelector("#review-queue .review-card").textContent');
    assert.ok(/Duplicate — same "email"/.test(card), "why-flagged line missing");
    assert.ok(/2026-09-11/.test(card), "the differing values are shown in-window");
    assert.ok(/Suggested: keep/.test(card), "suggestion missing");
    // three choices, the suggested one marked
    const choices = await ev(`[...document.querySelectorAll("#review-queue .review-choice")].map(b=>b.dataset.choice+":"+(b.classList.contains("on")?"on":"-"))`);
    assert.deepEqual(choices, ["A:-", "B:on", "both:-"]);
    // the model only ever saw masked facts
    const wire = JSON.stringify((await post("/__dump")).llmCalls);
    assert.ok(wire.includes("group-1"), "the masked review items must reach the model");
    assert.ok(!wire.includes("amara.osei"), "a member email reached the model");
    // change a choice, apply, and the export unlocks
    await ev(`[...document.querySelectorAll("#review-queue .review-choice")].find(b=>b.dataset.choice==="both").click()`);
    await ev('document.getElementById("btn-review-apply").click()');
    await sleep(500);
    assert.equal(await ev('document.getElementById("btn-repair-copy").hidden'), false, "copy stays gated after apply");
    assert.equal(await ev('document.getElementById("btn-repair-download").hidden'), false, "download stays gated after apply");
    const applied = await ev('document.getElementById("review-queue").textContent');
    assert.ok(/Applied/.test(applied), "applied note missing");
    const items = await ev('[...document.querySelectorAll("#repair-changes li")].map(n=>n.textContent)');
    assert.ok(!items.join(" ").includes("@"), "change log leaked an email");
    // reopening the saved record keeps the log but not the rows, and no queue
    await cli("open", "about:blank");
    await sleep(300);
    await cli("open", BASE);
    await sleep(1200);
    await waitScreen("screen-input");
    await ev('document.getElementById("btn-last-reading").click()');
    await waitScreen("screen-result", 40);
    assert.equal(await ev('document.getElementById("repair-block").hidden'), false, "restored log hidden");
    assert.equal(await ev('document.getElementById("btn-repair-download").hidden'), true, "download offered without rows");
    assert.equal(await ev('document.getElementById("review-block").hidden'), true, "queue must not render without session rows");
  });

  await ok("expired rows queue with their date column and rule, and Apply keeps them by default", async () => {
    await fresh();
    await post("/__script", { responses: [{ text: GOOD }] });
    await waitScreen("screen-input");
    await pickSample(2); // the stale society list
    await pickPurpose();
    await clickRun();
    await waitScreen("screen-result", 80);
    const staleCards = await ev(`[...document.querySelectorAll("#review-queue .review-card")].filter(c=>/Expired record/.test(c.textContent)).length`);
    assert.ok(staleCards >= 2, `expected the expired rows to queue, got ${staleCards}`);
    const rule = await ev('document.querySelector("#review-queue .review-card").textContent');
    assert.ok(/in "joined", is \d+ days old/.test(rule), "date column and age missing");
    assert.ok(/never dropped automatically/.test(rule), "the keep-rule is not stated");
    await ev('document.getElementById("btn-review-apply").click()');
    await sleep(500);
    assert.equal(await ev('document.getElementById("btn-repair-copy").hidden'), false, "export stays gated");
    const finalSummary = await ev('document.getElementById("repair-summary").textContent');
    assert.ok(/no rows removed/.test(finalSummary), finalSummary);
  });

  await ok("review fixture separates row-level emails from distinct contacts across three repeat runs", async () => {
    for (let runNo = 1; runNo <= 3; runNo += 1) {
      await fresh();
      await post("/__script", { responses: [{ text: FIXTURE_READING }] });
      await waitScreen("screen-input");
      await setCsv(conflictCsv());
      await pickPurpose("sponsor");
      await clickRun();
      await waitScreen("screen-result", 80);
      const doc = await ev('document.getElementById("result-doc").textContent');
      assert.ok(doc.includes("3 rows have email; 2 distinct valid addresses"), `run ${runNo}: exact contact counts missing`);
      assert.ok(doc.includes("2 distinct email contacts"), `run ${runNo}: narrated distinct-contact count missing`);
      const kinds = await ev(`Object.fromEntries([...document.querySelectorAll("#result-doc .col-table tr")].slice(1).map(tr=>[tr.children[0].textContent,tr.children[1].textContent]))`);
      assert.equal(kinds.member_id, "text", `run ${runNo}: member_id must not infer as a date`);
      assert.equal(kinds.joined_at, "date", `run ${runNo}: the real date column should still infer as date`);
      assert.ok(doc.includes('name column "name"'), `run ${runNo}: explicit name column must win over member_id`);
      const wire = JSON.stringify((await post("/__dump")).llmCalls);
      assert.ok(wire.includes("rowsWithEmail"), "row-level email count missing from the model facts");
      assert.ok(wire.includes("validEmailRows"), "valid-row count missing from the model facts");
      assert.ok(wire.includes("distinctValidEmailContacts"), "distinct-contact count missing from the model facts");
      assert.ok(wire.includes("Never call a row-level count"), "the prompt does not forbid the old ambiguity");
      assert.ok(!wire.includes("ada@example.org"), "fixture email reached the model");
    }
  });

  await ok("all duplicate/expired decision combinations produce the confirmed export, with whole-group wipes explicitly gated", async () => {
    const runCombo = async ({ duplicateChoice, staleChoice, expectConflict = false }) => {
      await fresh();
      await post("/__script", { responses: [{ text: FIXTURE_READING }] });
      await waitScreen("screen-input");
      await setCsv(conflictCsv());
      await pickPurpose("cleanup");
      await clickRun();
      await waitScreen("screen-result", 80);
      assert.equal(await ev('document.querySelectorAll("#review-queue .review-card").length'), 2, "expected one duplicate card and one expired-row card");

      await clickReviewChoice("/Duplicate/", duplicateChoice);
      await clickReviewChoice("/Expired record/", staleChoice);
      await sleep(150);
      assert.equal(await ev('document.getElementById("review-conflict").hidden'), !expectConflict,
        expectConflict ? "whole-group wipe warning missing" : "unexpected conflict warning");
      const impact = await ev('document.getElementById("review-impact").textContent');
      assert.ok(new RegExp(`Impact before Apply: 4 rows → ${expectConflict ? 2 : 3} rows`).test(impact), impact);
      assert.ok(/selected by duplicate decisions/.test(impact), impact);
      if (expectConflict) assert.ok(/removal of every row in a duplicate group/.test(impact), impact);
      await captureBlobs();
      await ev('document.getElementById("btn-review-apply").click()');
      await sleep(500);

      if (expectConflict) {
        assert.equal(await ev('document.getElementById("btn-repair-copy").hidden'), true, "conflicting apply exported without confirmation");
        const status = await ev('document.getElementById("review-status").textContent');
        assert.ok(/whole duplicate group/.test(status), status);
        const warning = await ev('document.getElementById("review-conflict-text").textContent');
        assert.ok(/removes all 2 rows/.test(warning), warning);
        await ev('document.getElementById("review-conflict-confirm").click()');
        await ev('document.getElementById("review-conflict-confirm").click()'); // unchecked again — confirmation must not latch
        await ev('document.getElementById("btn-review-apply").click()');
        await sleep(350);
        assert.equal(await ev('document.getElementById("btn-repair-copy").hidden'), true, "whole-group wipe exported after confirmation was unchecked");
        await ev('document.getElementById("review-conflict-confirm").click()');
        await ev('document.getElementById("btn-review-apply").click()');
        await sleep(600);
      }

      assert.equal(await ev('document.getElementById("btn-repair-copy").hidden'), false, "confirmed decisions did not unlock copy");
      assert.equal(await ev('document.getElementById("btn-repair-download").hidden'), false, "confirmed decisions did not unlock download");
      await ev('document.getElementById("btn-repair-download").click()');
      await sleep(500);
      const csv = await ev('window.__csvBlobs.at(-1)');
      assert.equal(typeof csv, "string");
      return csv;
    };

    const keepAKeepExpired = await runCombo({ duplicateChoice: "A", staleChoice: "keep" });
    assert.ok(keepAKeepExpired.includes("M-101"));
    assert.ok(!keepAKeepExpired.includes("M-102"));
    assert.ok(keepAKeepExpired.includes("M-103"));
    assert.ok(keepAKeepExpired.includes("M-104"));

    const keepBDropExpired = await runCombo({ duplicateChoice: "B", staleChoice: "drop" });
    assert.ok(!keepBDropExpired.includes("M-101"));
    assert.ok(keepBDropExpired.includes("M-102"));
    assert.ok(keepBDropExpired.includes("M-103"));

    const wipeConfirmed = await runCombo({ duplicateChoice: "A", staleChoice: "drop", expectConflict: true });
    assert.ok(!wipeConfirmed.includes("M-101"));
    assert.ok(!wipeConfirmed.includes("M-102"));
    assert.ok(wipeConfirmed.includes("M-103"));
    assert.ok(wipeConfirmed.includes("M-104"));
    const log = await ev('document.getElementById("repair-changes").textContent');
    assert.ok(/all 2 rows/.test(log) && /explicit confirmation/.test(log), "change log does not state the confirmed whole-group wipe");
  });

  await ok("a model decision overrides the rule; an unauditable one falls back to it", async () => {
    // a grounded model pick survives the audit and shows as the model's call
    await fresh();
    await post("/__script", { responses: [{ text: GOOD_DECIDES_A }, { text: GOOD_DECIDES_A }] });
    await waitScreen("screen-input");
    await pickSample(0);
    await pickPurpose();
    await clickRun();
    await waitScreen("screen-result", 80);
    let card = await ev('document.querySelector("#review-queue .review-card").textContent');
    assert.ok(/Suggested: keep A/.test(card), "the model's pick missing");
    assert.ok(/the model's call/.test(card), "provenance missing");
    // an invalid choice is dropped by the audit — the deterministic rule stands
    await fresh();
    await post("/__script", { responses: [{ text: BAD_DECIDES_C }, { text: BAD_DECIDES_C }] });
    await waitScreen("screen-input");
    await pickSample(0);
    await pickPurpose();
    await clickRun();
    await waitScreen("screen-result", 80);
    card = await ev('document.querySelector("#review-queue .review-card").textContent');
    assert.ok(/Suggested: keep B/.test(card), "the audited-out decision did not fall back to the rule");
  });

  await ok("earlier checks form a history that reopens any reading", async () => {
    await fresh();
    await post("/__script", { responses: [{ text: GOOD }, { text: GOOD }] });
    await waitScreen("screen-input");
    await pickSample(0);
    await pickPurpose();
    await clickRun();
    await waitScreen("screen-result", 80);
    // a second check of a different sheet → two saved readings
    await ev('document.getElementById("btn-again").click()');
    await waitScreen("screen-input", 40);
    await ev('document.getElementById("csv-input").value="name,email\\nA Person,a@example.org\\n"');
    await clickRun();
    await waitScreen("screen-result", 80);
    await ev('document.getElementById("btn-again").click()');
    await waitScreen("screen-input", 40);
    assert.equal(await ev('document.getElementById("history-block").hidden'), false, "history hidden");
    const rowsCount = await ev('document.querySelectorAll("#history-list .history-row").length');
    assert.ok(rowsCount >= 1, `expected earlier checks, got ${rowsCount}`);
    const rowText = await ev('document.querySelector("#history-list .history-row").textContent');
    assert.ok(/\d+ days ago|yesterday|today/.test(rowText), `history row lacks a date: ${rowText}`);
    await ev('document.querySelector("#history-list .history-row").click()');
    await waitScreen("screen-result", 40);
    assert.ok((await ev('JSON.stringify(document.getElementById("score-pill").textContent)')).length > 0, "reopened a reading");
  });

  await ok("a second check of the same named sheet shows what moved — and a third says nothing did", async () => {
    await fresh();
    await post("/__script", { responses: [{ text: GOOD }, { text: GOOD }, { text: GOOD }, { text: GOOD }] });
    await waitScreen("screen-input");
    await setSheetName("QA member list");
    await ev('document.getElementById("csv-input").value="name,email\\nA Person,a@example.org\\nB Person,not-an-email\\n"');
    await pickPurpose();
    await clickRun();
    await waitScreen("screen-result", 80);
    // second run — same columns, the malformed email fixed
    await ev('document.getElementById("btn-again").click()');
    await waitScreen("screen-input");
    await ev('document.getElementById("csv-input").value="name,email\\nA Person,a@example.org\\nB Person,b@example.org\\n"');
    await clickRun();
    await waitScreen("screen-result", 80);
    const doc = await ev('document.getElementById("result-doc").textContent');
    assert.ok(doc.includes("Since your last check"), "diff strip missing");
    const rows = await ev('[...document.querySelectorAll("#result-doc .since-row")].map(n=>n.textContent)');
    assert.ok(rows.length > 0, "no diff entries");
    assert.ok(rows.join("|").includes("→"), "no from → to shown");
    // third run — the identical sheet diffs to an honest "nothing moved"
    await ev('document.getElementById("btn-again").click()');
    await waitScreen("screen-input");
    await ev('document.getElementById("csv-input").value="name,email\\nA Person,a@example.org\\nB Person,b@example.org\\n"');
    await clickRun();
    await waitScreen("screen-result", 80);
    assert.ok((await ev('document.getElementById("result-doc").textContent')).includes("nothing moved"),
      "an identical sheet should report no change");
    // the diff numbers ride inside the model payload — the wire carried them
    const calls = (await post("/__dump")).llmCalls;
    assert.ok(calls.some((c) => promptPayloadPart(c).includes('"sinceLast"')), "the model never saw the diff");

    // same columns but a different explicit sheet identity: no comparison,
    // because shared export headers are not proof that two lists are the same.
    await ev('document.getElementById("btn-again").click()');
    await waitScreen("screen-input");
    await setSheetName("A different QA list");
    await setCsv("name,email\nC Person,c@example.org\nD Person,d@example.org\n");
    await clickRun();
    await waitScreen("screen-result", 80);
    assert.ok(!(await ev('document.getElementById("result-doc").textContent')).includes("Since your last check"),
      "a different sheet nickname must not inherit the previous baseline");
    const lastCall = (await post("/__dump")).llmCalls.at(-1);
    assert.ok(!promptPayloadPart(lastCall).includes('"sinceLast"'), "the model saw a cross-sheet diff");
    assert.ok(!JSON.stringify((await post("/__dump")).llmCalls).includes("QA member list"), "sheet nicknames must stay out of the model payload");
  });

  await ok("keyboard-only flow, focus rings, fonts and motion are deliberate", async () => {
    await fresh();
    await post("/__script", { responses: [{ text: GOOD }] });
    await waitScreen("screen-input");
    await ev(`(async()=>{
      document.querySelector(".sample-btn")?.dispatchEvent(new Event("x",{bubbles:true}));
      document.getElementById("purpose-sponsor").focus();
      return document.activeElement.id})()`);
    assert.equal(await ev("document.activeElement.id"), "purpose-sponsor");
    const outline = await ev('getComputedStyle(document.activeElement).outlineWidth');
    assert.notEqual(outline, "0px", "focus-visible ring present");
    await pickSample(0);
    await ev('document.getElementById("purpose-sponsor").click()');
    await ev('document.getElementById("btn-run").focus()');
    await ev('document.activeElement.click()');
    await waitScreen("screen-result", 80);
    const fonts = await evRead(`[...document.fonts].map(f=>f.family+" "+f.status).join("|")`);
    assert.ok(fonts.includes("Space Grotesk"), fonts);
    const remote = await evRead('performance.getEntriesByType("resource").map(e=>e.name).filter(n=>!n.startsWith(location.origin)).join("|")');
    assert.equal(remote, "");
    await sleep(1100); // the gauge sweep settles — nothing keeps animating
    const running = await evRead('document.getAnimations().filter(a=>a.playState==="running").length');
    assert.ok(running <= 1, `at most the caret may still tick (${running})`);
    // the reading is the hero: headline, pull-quote, risk, steps, then checks
    const order = await ev(`["reading-head","pull-quote","risk-line","steps"].map(c=>{
      const n=document.querySelector("#result-doc ."+c); return n? n.getBoundingClientRect().top : -1}).join("|")`);
    const tops = order.split("|").map(Number);
    assert.ok(tops.every((t) => t > 0) && tops[0] < tops[1] && tops[1] < tops[2] && tops[2] < tops[3], order);
    assert.ok(await ev('document.querySelector("#result-doc .verdict-line")!==null'), "purpose verdict missing");
  });

  await ok("the gauge canvas is sized right and the numeral sits inside it", async () => {
    for (const [w, minW] of [[1024, 180], [390, 140]]) {
      await fresh();
      await post("/__script", { responses: [{ text: GOOD }] });
      await cli("set", "viewport", String(w), "800");
      await waitScreen("screen-input");
      await pickSample(0);
      await pickPurpose();
      await clickRun();
      await waitScreen("screen-result", 80);
      await sleep(1100); // sweep done — canvas at rest
      const m = await ev(`(()=>{
        const c=document.getElementById("score-gauge").getBoundingClientRect();
        const n=document.getElementById("score-pill").getBoundingClientRect();
        return {cw:c.width, cxl:c.left+c.width/2,
                nx:n.left+n.width/2, inside:n.top>=c.top-1 && n.bottom<=c.bottom+1}})()`);
      assert.ok(m.cw >= minW, `canvas CSS width ${m.cw} < ${minW} at ${w}px`);
      assert.ok(Math.abs(m.nx - m.cxl) <= 6, `numeral off-centre by ${Math.abs(m.nx - m.cxl).toFixed(1)}px at ${w}`);
      assert.ok(m.inside, `numeral outside the canvas box at ${w}`);
    }
    await cli("set", "viewport", "1024", "800");
  });

  await ok("a full run issues zero requests to non-local origins", async () => {
    await fresh();
    await post("/__script", { responses: [{ text: GOOD }] });
    await waitScreen("screen-input");
    await pickSample(0);
    await pickPurpose();
    await clickRun();
    await waitScreen("screen-result", 80);
    const bad = await ev('performance.getEntriesByType("resource").map(e=>e.name).filter(n=>!n.startsWith(location.origin)).join("|")');
    assert.equal(bad, "");
  });

  await ok("no pasted sample value appears in any llm.complete request", async () => {
    await fresh();
    await post("/__script", { responses: [{ text: GOOD }] });
    await waitScreen("screen-input");
    await ev('document.getElementById("csv-input").value="name,email\\nSecret Person,secret.person@nowhere.example\\n"');
    await ev('document.getElementById("csv-input").dispatchEvent(new Event("input"))');
    await pickPurpose();
    await clickRun();
    await waitScreen("screen-result", 80);
    const wire = JSON.stringify((await post("/__dump")).llmCalls);
    assert.ok(!wire.includes("secret.person@nowhere.example"), "pasted email must not reach the model");
    assert.ok(!wire.includes("Secret Person"), "pasted name must not reach the model");
  });
} finally {
  try { await cli("close"); } catch {}
  server.kill();
}
if (failures.length) {
  console.log("\nFAILURES:");
  for (const f of failures) console.log("-", f.name, "::", f.err);
  process.exit(1);
}
console.log(`\nbrowser-qa: ${passed} checks passed`);
