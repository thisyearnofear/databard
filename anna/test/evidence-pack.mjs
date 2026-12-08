// Reviewer evidence-pack capture for post-review correctness hardening.
// Synthetic data only, fake host only, no real model and no real storage.
// Usage: node test/evidence-pack.mjs

import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { readFileSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";

const here = dirname(fileURLToPath(import.meta.url));
const appVersion = JSON.parse(readFileSync(join(here, "../app.json"), "utf8")).version;
const outDir = process.env.EVIDENCE_DIR || join(here, `../evidence/v${appVersion}`);
const SESSION = process.env.AGENT_BROWSER_SESSION || "databard-anna-evidence";
const PORT = process.env.EVIDENCE_PORT || "4627";
const BASE = `http://127.0.0.1:${PORT}`;
const run = promisify(execFile);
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
const post = (p, b) => fetch(`${BASE}${p}`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(b || {}),
}).then((r) => r.json());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const artifacts = [];

const ev = async (js) => {
  const out = (await cli("eval", js)).trim();
  try { return JSON.parse(out); } catch { return out; }
};
const screen = async () => ev('[...document.querySelectorAll(".screen")].find(s=>!s.hidden)?.id');
async function waitScreen(id, tries = 90) {
  for (let i = 0; i < tries; i += 1) {
    if ((await screen()) === id) return;
    await sleep(250);
  }
  assert.equal(await screen(), id);
}
async function writeArtifact(name, data) {
  const body = typeof data === "string" ? data : JSON.stringify(data, null, 2);
  await writeFile(join(outDir, name), body);
  artifacts.push(name);
}
async function shot(name, scrollTo = null) {
  await waitScreen("screen-result");
  if (scrollTo) {
    await ev(`document.querySelector(${JSON.stringify(scrollTo)})?.scrollIntoView({block:"start"})||true`);
    await sleep(200);
  }
  await cli("set", "viewport", "520", "700");
  const bottom = Number(await ev("Math.ceil(document.querySelector('main').getBoundingClientRect().bottom + 12)"));
  await cli("set", "viewport", "520", String(Math.max(700, bottom)));
  await ev("document.activeElement?.blur()||true");
  await sleep(200);
  await cli("screenshot", join(outDir, name));
  artifacts.push(name);
}

const isoDaysAgo = (days) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
const conflictCsv = () => [
  "member_id,name,email,joined_at",
  `M-101,Ada,ada@example.org,${isoDaysAgo(400)}`,
  `M-102,Ada Alt,Ada@example.org,${isoDaysAgo(10)}`,
  `M-103,Ben,ben@example.org,${isoDaysAgo(10)}`,
  `M-104,No Email,,${isoDaysAgo(10)}`,
].join("\n");

const FIXTURE_READING = JSON.stringify({
  headline: 'The "email" duplicate hides the real reach',
  verdict: "Quote 3 unique member candidates only after the duplicate call.",
  claim: 'You can defend 3 unique member candidates and 2 distinct email contacts once the duplicate in "email" is resolved.',
  risk: "Using the 4 rows as a headcount overstates the list before cleanup.",
  steps: ['Resolve the duplicate rows in "email".', "Keep row-level email counts separate from distinct contacts."],
});
const SIMPLE_READING = JSON.stringify({
  headline: 'The "email" column decides whether this is safe',
  verdict: 'Use it only after the "email" cleanup.',
  claim: 'The list can be used once the problems in "email" are resolved.',
  risk: 'Using it as-is risks sending the wrong row to the wrong person.',
  steps: ['Resolve the rows in "email".', 'Export only after confirming the cleanup.'],
});
const SEMANTIC_BAD = JSON.stringify({
  headline: 'The "email" duplicate hides the real reach',
  verdict: "Quote the corrected contact count only after cleanup.",
  claim: "You can email 3 distinct email contacts today.",
  risk: "Using the 4 rows as a headcount overstates the list before cleanup.",
  steps: ['Resolve the duplicate rows in "email".'],
});

const setCsv = (csv) => ev(`document.getElementById("csv-input").value=${JSON.stringify(csv)}`);
const setSheetName = (name) => ev(`(()=>{const el=document.getElementById("sheet-name");el.value=${JSON.stringify(name)};el.dispatchEvent(new Event("input",{bubbles:true}));return true})()`);
const pickPurpose = (p = "sponsor") => ev(`document.getElementById("purpose-${p}").click()||true`);
const clickRun = () => ev('document.getElementById("btn-run").click()||true');
const clickReviewChoice = (cardRe, choice) => ev(`[...document.querySelectorAll("#review-queue .review-card")].find(c=>${cardRe}.test(c.textContent))?.querySelector('[data-choice="${choice}"]')?.click()||true`);
const captureBlobs = () => ev(`window.__csvBlobs=[];window.__origCreateObjectURL=window.__origCreateObjectURL||URL.createObjectURL.bind(URL);URL.createObjectURL=(b)=>{b.text().then(t=>window.__csvBlobs.push(t));return window.__origCreateObjectURL(b)};true`);

async function fresh() {
  await post("/__reset");
  await cli("open", "about:blank");
  await sleep(250);
  await cli("open", BASE);
  await waitScreen("screen-input", 30);
}
async function runSheet({ csv, purpose = "sponsor", sheetName = null, responses = [{ text: SIMPLE_READING }] }) {
  if (responses.length) await post("/__script", { responses });
  if (sheetName !== null) await setSheetName(sheetName);
  await setCsv(csv);
  await pickPurpose(purpose);
  await clickRun();
  await waitScreen("screen-result");
}
async function freshRun(args) {
  await fresh();
  await runSheet(args);
}
async function resultText() {
  return ev('document.getElementById("result-doc").textContent');
}
async function dumpWire(name) {
  const dump = await post("/__dump");
  await writeArtifact(name, dump.llmCalls);
  return dump.llmCalls;
}

const server = spawn(process.execPath, [join(here, "fake-host-server.mjs")], { env: { ...process.env, PORT } });
try {
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("fake host did not start")), 8000);
    server.once("error", reject);
    server.stdout.on("data", (d) => { if (String(d).includes("fake host on")) { clearTimeout(t); resolve(); } });
  });
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  await cli("open", "about:blank");
  await cli("set", "media", "dark");

  const fixture = conflictCsv();
  await writeArtifact("fixture-member-conflict.csv", fixture);

  // 1. Three repeated runs: exact row/contact semantics and inference.
  for (let n = 1; n <= 3; n += 1) {
    await freshRun({ csv: fixture, responses: [{ text: FIXTURE_READING }] });
    const doc = await resultText();
    assert.ok(doc.includes("3 rows have email; 2 distinct valid addresses"));
    assert.ok(doc.includes("2 distinct email contacts"));
    assert.ok(doc.includes("Trusted counts"));
    assert.ok(doc.includes("Rows with email"));
    assert.ok(doc.includes("Rows are not people"));
    assert.ok(doc.includes("name column \"name\""));
    await writeArtifact(`contact-run-${n}-result.txt`, doc);
    await shot(`contact-run-${n}-result.png`);
    const wire = await dumpWire(`contact-run-${n}-model-wire.json`);
    const wireText = JSON.stringify(wire);
    assert.ok(wireText.includes("rowsWithEmail"));
    assert.ok(wireText.includes("validEmailRows"));
    assert.ok(wireText.includes("distinctValidEmailContacts"));
    assert.ok(wireText.includes("metricSemantics"));
    assert.ok(!wireText.includes("ada@example.org"));
    assert.ok(!wireText.includes("Ada Alt"));
  }

  // 2. Semantic audit: a row-level number cannot masquerade as contacts.
  await freshRun({ csv: fixture, responses: [{ text: SEMANTIC_BAD }, { text: FIXTURE_READING }] });
  const semanticDoc = await resultText();
  assert.ok(semanticDoc.includes("2 distinct email contacts"));
  await writeArtifact("semantic-audit-result.txt", semanticDoc);
  await writeArtifact("semantic-audit-scripted-responses.json", {
    firstRejectedReply: JSON.parse(SEMANTIC_BAD),
    secondAcceptedReply: JSON.parse(FIXTURE_READING),
    why: "3 is a real row-level number in the payload, so numeric grounding alone would have accepted it; the semantic audit rejects it because it is attached to distinct contacts.",
  });
  const semanticWire = await dumpWire("semantic-audit-model-wire.json");
  assert.equal(semanticWire.length, 2);
  assert.ok(JSON.stringify(semanticWire[1]).includes("distinct-contact claim must use exactly 2"));
  await shot("semantic-audit-corrected-result.png");

  // 3. Every meaningful duplicate/expired combination, with actual CSV output.
  const combos = [
    ["a-keep", "A", "keep", false, ["M-101", "M-103", "M-104"], ["M-102"]],
    ["a-drop-confirmed", "A", "drop", true, ["M-103", "M-104"], ["M-101", "M-102"]],
    ["b-keep", "B", "keep", false, ["M-102", "M-103", "M-104"], ["M-101"]],
    ["b-drop", "B", "drop", false, ["M-102", "M-103", "M-104"], ["M-101"]],
    ["both-keep", "both", "keep", false, ["M-101", "M-102", "M-103", "M-104"], []],
    ["both-drop", "both", "drop", false, ["M-102", "M-103", "M-104"], ["M-101"]],
  ];
  const decisionIndex = [];
  for (const [slug, duplicateChoice, staleChoice, conflict, present, absent] of combos) {
    await freshRun({ csv: fixture, purpose: "cleanup", responses: [{ text: FIXTURE_READING }] });
    await clickReviewChoice("/Duplicate/", duplicateChoice);
    await clickReviewChoice("/Expired record/", staleChoice);
    await sleep(200);
    const impact = await ev('document.getElementById("review-impact").textContent');
    assert.ok(impact.includes("Impact before Apply: 4 rows"));
    await captureBlobs();
    if (conflict) {
      await ev('document.getElementById("btn-review-apply").click()');
      await sleep(350);
      assert.equal(await ev('document.getElementById("btn-repair-copy").hidden'), true);
      await writeArtifact(`decision-${slug}-blocked-status.txt`, await ev('document.getElementById("review-status").textContent'));
      await shot(`decision-${slug}-blocked.png`, "#review-block");
      await ev('document.getElementById("review-conflict-confirm").click()');
    } else {
      await shot(`decision-${slug}-review.png`, "#review-block");
    }
    await ev('document.getElementById("btn-review-apply").click()');
    await sleep(600);
    assert.equal(await ev('document.getElementById("btn-repair-download").hidden'), false);
    await ev('document.getElementById("btn-repair-download").click()');
    await sleep(450);
    const csvOut = await ev("window.__csvBlobs.at(-1)");
    assert.equal(typeof csvOut, "string");
    for (const id of present) assert.ok(csvOut.includes(id), `${slug}: ${id} missing`);
    for (const id of absent) assert.ok(!csvOut.includes(id), `${slug}: ${id} present`);
    const changeLog = await ev('document.getElementById("repair-changes").innerText');
    assert.ok(changeLog.includes("Apply receipt"));
    assert.ok(changeLog.includes("CSV sha256"));
    const dump = await post("/__dump");
    const last = dump.kv["readings/last"];
    const savedRecord = last?.key ? dump.kv[last.key] : null;
    const receipt = savedRecord?.repair?.receipt;
    assert.ok(receipt, "saved record carries a machine-readable apply receipt");
    assert.equal(receipt.confirmedDecisions, 2);
    assert.equal(receipt.decisions.length, 2);
    const receiptText = JSON.stringify(receipt);
    for (const forbidden of ["ada@example.org", "Ada Alt", "M-101", "M-102"]) {
      assert.ok(!receiptText.includes(forbidden), `receipt leaked ${forbidden}`);
    }
    await writeArtifact(`decision-${slug}-receipt.json`, receipt);
    await writeArtifact(`decision-${slug}-export.csv`, csvOut);
    await writeArtifact(`decision-${slug}-impact-and-log.txt`, `${impact}\n\n${changeLog}`);
    await shot(`decision-${slug}-after-apply.png`, "#repair-block");
    decisionIndex.push({ slug, duplicateChoice, staleChoice, conflictGated: conflict, present, absent });
  }
  await writeArtifact("decision-combinations.json", decisionIndex);

  // 4. Same-list comparisons require the typed nickname; headers are not identity.
  const simpleV1 = "name,email\nA Person,a@example.org\nB Person,not-an-email\n";
  const simpleV2 = "name,email\nA Person,a@example.org\nB Person,b@example.org\n";
  await freshRun({ csv: simpleV1, sheetName: "QA member list", responses: [{ text: SIMPLE_READING }, { text: SIMPLE_READING }, { text: SIMPLE_READING }, { text: SIMPLE_READING }, { text: SIMPLE_READING }] });
  await ev('document.getElementById("btn-again").click()');
  await waitScreen("screen-input");
  await runSheet({ csv: simpleV2, responses: [] });
  const movedDoc = await resultText();
  await writeArtifact("comparison-same-list-nickname-status.txt", await ev('document.getElementById("sheet-name-status").textContent'));
  await writeArtifact("comparison-same-list-second-run.txt", movedDoc);
  assert.ok(movedDoc.includes("Since your last check"));
  await shot("comparison-same-list-moved.png");

  await ev('document.getElementById("btn-again").click()');
  await waitScreen("screen-input");
  await runSheet({ csv: simpleV2, responses: [] });
  const unmovedDoc = await resultText();
  await writeArtifact("comparison-same-list-third-run.txt", unmovedDoc);
  assert.ok(unmovedDoc.includes("nothing moved"));
  await shot("comparison-same-list-nothing-moved.png");

  await ev('document.getElementById("btn-again").click()');
  await waitScreen("screen-input");
  await runSheet({ csv: "name,email\nC Person,c@example.org\nD Person,d@example.org\n", sheetName: "A different QA list", responses: [] });
  const differentDoc = await resultText();
  assert.ok(!differentDoc.includes("Since your last check"));
  await writeArtifact("comparison-different-nickname.txt", differentDoc);
  const comparisonWire = await dumpWire("comparison-model-wire.json");
  assert.ok(!JSON.stringify(comparisonWire).includes("QA member list"));

  // 5. File picker proof: file contents load, filename does not become identity.
  const uploadPath = join(outDir, "file-picker-upload.csv");
  await writeFile(uploadPath, "name,email\nUpload Person,upload@example.org\n");
  artifacts.push("file-picker-upload.csv");
  await fresh();
  await cli("upload", "#file-input", uploadPath);
  await sleep(500);
  const fileProof = {
    textareaContainsUploadedEmail: await ev('document.getElementById("csv-input").value.includes("upload@example.org")'),
    sheetNicknameAfterUpload: await ev('document.getElementById("sheet-name").value'),
    expected: "contents load into the textarea; the filename does not silently become comparison identity",
  };
  assert.equal(fileProof.textareaContainsUploadedEmail, true);
  assert.equal(fileProof.sheetNicknameAfterUpload, "");
  await writeArtifact("file-picker-proof.json", fileProof);

  // 6. Privacy proof: checkpoint and model wire carry no row values or nickname;
  // no non-local resource origins are requested.
  const secretCsv = "name,email\nSecret Person,secret.person@nowhere.example\n";
  await fresh();
  await post("/__script", { responses: [{ text: SIMPLE_READING, delayMs: 1300 }] });
  await setSheetName("Private QA nickname");
  await setCsv(secretCsv);
  await pickPurpose();
  await clickRun();
  let checkpoint = null;
  for (let i = 0; i < 30; i += 1) {
    checkpoint = (await post("/__dump")).kv["databard/active-task"];
    if (checkpoint) break;
    await sleep(150);
  }
  assert.ok(checkpoint, "checkpoint was not written");
  await writeArtifact("privacy-checkpoint.json", checkpoint);
  const checkpointText = JSON.stringify(checkpoint);
  for (const forbidden of ["secret.person@nowhere.example", "Secret Person"]) {
    assert.ok(!checkpointText.includes(forbidden), `checkpoint leaked row value ${forbidden}`);
  }
  assert.ok(checkpointText.includes("Private QA nickname"), "checkpoint intentionally keeps the visible sheet nickname as metadata");
  await waitScreen("screen-result");
  const privacyWire = await dumpWire("privacy-model-wire.json");
  const privacyWireText = JSON.stringify(privacyWire);
  for (const forbidden of ["secret.person@nowhere.example", "Secret Person", "Private QA nickname"]) {
    assert.ok(!privacyWireText.includes(forbidden), `model wire leaked ${forbidden}`);
  }
  const origins = await ev('performance.getEntriesByType("resource").map(e=>e.name).filter(n=>!n.startsWith(location.origin))');
  assert.deepEqual(origins, []);
  await writeArtifact("privacy-network-origins.json", { nonLocalResourceOrigins: origins });

  // 7. Reviewer README, then a manifest of every artifact. The manifest
  // cannot meaningfully hash itself, so it lists itself but hashes every
  // other file, including the README and upload fixture.
  const app = JSON.parse(await readFile(join(here, "../app.json"), "utf8"));
  const readme = `# DataBard Anna v${app.version} reviewer evidence pack\n\nSynthetic data only. Captured against the local fake Anna host; no real member data, real model account, or real storage was used.\n\n## Acceptance map\n\n- Contact counts: \`contact-run-*-result.txt/png\` show three repeated runs with \`3 rows have email\` and \`2 distinct valid addresses\`, plus the deterministic Trusted counts glossary; \`contact-run-*-model-wire.json\` shows the exact separated metric names and machine-readable metric semantics.\n- Semantic audit: \`semantic-audit-model-wire.json\` shows the first reply rejected because a row-level 3 was attached to distinct contacts, then corrected on redraft.\n- Cleanup decisions: \`decision-combinations.json\` indexes all six duplicate/expired combinations. Each \`decision-*-export.csv\` is the exact CSV content handed to the download blob; each \`*-impact-and-log.txt\` pairs the pre-apply impact preview, final change log, and row-free apply receipt with the output CSV hash; each \`*-receipt.json\` is the machine-readable receipt itself.\n- Whole-group wipe gate: \`decision-a-drop-confirmed-blocked.png\` and \`decision-a-drop-confirmed-blocked-status.txt\` show the blocked state before explicit confirmation; the export shows the confirmed final outcome.\n- Sheet identity: \`comparison-same-list-nickname-status.txt\` shows the explicit match status; \`comparison-same-list-*\` shows movement and no-movement for the same typed nickname; \`comparison-different-nickname.txt\` shows that identical headers are not enough. \`comparison-model-wire.json\` proves the nickname is not sent to the model.\n- File picking: \`file-picker-proof.json\` proves file contents load and filenames do not silently become identity.\n- Privacy: \`privacy-checkpoint.json\`, \`privacy-model-wire.json\`, and \`privacy-network-origins.json\` cover row-free checkpoints/model payloads and zero non-local resource origins. The checkpoint intentionally contains the typed list nickname as metadata; the model wire does not.\n\nSee \`manifest.json\` for hashes and the complete artifact list.\n`;
  await writeArtifact("README.md", readme);
  const hashes = {};
  for (const name of artifacts) {
    const body = await readFile(join(outDir, name));
    hashes[name] = createHash("sha256").update(body).digest("hex");
  }
  const manifest = {
    app: "DataBard Anna app",
    version: app.version,
    generatedAt: new Date().toISOString(),
    syntheticDataOnly: true,
    fakeHostOnly: true,
    artifacts: [...artifacts, "manifest.json"],
    sha256: hashes,
    acceptanceMap: {
      contactCounts: ["contact-run-1-result.txt", "contact-run-1-model-wire.json", "contact-run-1-result.png"],
      semanticAudit: ["semantic-audit-scripted-responses.json", "semantic-audit-model-wire.json", "semantic-audit-corrected-result.png"],
      decisionCombinations: ["decision-combinations.json", "decision-a-drop-confirmed-blocked.png", "decision-a-drop-confirmed-export.csv"],
      sheetIdentity: ["comparison-same-list-nickname-status.txt", "comparison-same-list-second-run.txt", "comparison-same-list-third-run.txt", "comparison-different-nickname.txt", "comparison-model-wire.json"],
      filePicker: ["file-picker-upload.csv", "file-picker-proof.json"],
      privacy: ["privacy-checkpoint.json", "privacy-model-wire.json", "privacy-network-origins.json"],
    },
  };
  await writeFile(join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2));
  console.log(`evidence pack written: ${outDir}`);
  console.log(`artifacts: ${artifacts.length + 1}`);
} finally {
  try { await cli("close"); } catch {}
  server.kill();
}
