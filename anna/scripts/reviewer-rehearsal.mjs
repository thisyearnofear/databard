#!/usr/bin/env node
// Reviewer rehearsal validator. The capture path is the same scripted,
// fresh-browser reviewer fixture used by test/evidence-pack.mjs; this script
// then checks the artifacts as a reviewer would: exact semantics, actual
// exported CSVs, conflict gates, comparison identity, privacy and hashes.
//
// Usage:
//   node scripts/reviewer-rehearsal.mjs --capture
//   node scripts/reviewer-rehearsal.mjs --dir evidence/v0.1.5

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const annaDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const dirArg = argv[argv.indexOf("--dir") + 1] && argv.includes("--dir") ? argv[argv.indexOf("--dir") + 1] : null;
const appVersion = JSON.parse(readFileSync(join(annaDir, "app.json"), "utf8")).version;
const evidenceDir = resolve(annaDir, dirArg || process.env.REHEARSAL_DIR || `evidence/v${appVersion}`);
const shouldCapture = argv.includes("--capture");
const reportPath = join(evidenceDir, "reviewer-rehearsal.json");
const checks = [];

function check(name, ok, detail = "") {
  checks.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}
const read = (name) => readFileSync(join(evidenceDir, name), "utf8");
const json = (name) => JSON.parse(read(name));
const exists = (name) => existsSync(join(evidenceDir, name));
const sha256 = (name) => createHash("sha256").update(readFileSync(join(evidenceDir, name))).digest("hex");

if (shouldCapture) {
  console.log(`[rehearsal] capturing reviewer evidence into ${evidenceDir}`);
  const r = spawnSync(process.execPath, [join(annaDir, "test/evidence-pack.mjs")], {
    cwd: annaDir,
    encoding: "utf8",
    env: { ...process.env, EVIDENCE_DIR: evidenceDir, AGENT_BROWSER_SESSION: "databard-reviewer-rehearsal" },
    maxBuffer: 12 * 1024 * 1024,
  });
  process.stdout.write(r.stdout ?? "");
  process.stderr.write(r.stderr ?? "");
  if (r.status !== 0) {
    check("reviewer evidence capture", false, `exit ${r.status}`);
    writeReport(false);
    process.exit(1);
  }
  check("reviewer evidence capture", true);
}

function writeReport(ok) {
  mkdirSync(evidenceDir, { recursive: true });
  writeFileSync(reportPath, JSON.stringify({
    gate: "databard-anna-reviewer-rehearsal",
    v: 1,
    ok,
    evidenceDir,
    generatedAt: new Date().toISOString(),
    checks,
    note: "Local fake-host rehearsal validates reviewer-visible behavior. It is not a substitute for the immutable-cloud fresh-install pass.",
  }, null, 2));
}

try {
  check("evidence directory exists", existsSync(evidenceDir), evidenceDir);
  check("reviewer fixture exists", exists("fixture-member-conflict.csv"));

  for (const n of [1, 2, 3]) {
    const name = `contact-run-${n}-result.txt`;
    const text = exists(name) ? read(name) : "";
    check(`run ${n} separates rows from contacts`, text.includes("3 rows have email") && text.includes("2 distinct valid addresses") && text.includes("2 distinct email contacts"));
    check(`run ${n} shows deterministic metric glossary`, text.includes("Trusted counts") && text.includes("Rows with email") && text.includes("Rows are not people"));
    const wireName = `contact-run-${n}-model-wire.json`;
    const wire = exists(wireName) ? read(wireName) : "";
    check(`run ${n} model wire carries metric semantics`, wire.includes("metricSemantics") && wire.includes("distinctValidEmailContacts"));
    check(`run ${n} model wire hides row values`, !wire.includes("ada@example.org") && !wire.includes("Ada Alt"));
  }

  const semanticWire = exists("semantic-audit-model-wire.json") ? read("semantic-audit-model-wire.json") : "";
  check("semantic audit rejects row-level number as distinct contacts", semanticWire.includes("distinct-contact claim must use exactly 2"));

  const combos = exists("decision-combinations.json") ? json("decision-combinations.json") : [];
  check("all six duplicate/expired combinations captured", combos.length === 6, `${combos.length}/6`);
  for (const combo of combos) {
    const csvName = `decision-${combo.slug}-export.csv`;
    const logName = `decision-${combo.slug}-impact-and-log.txt`;
    const csv = exists(csvName) ? read(csvName) : "";
    const log = exists(logName) ? read(logName) : "";
    check(`${combo.slug} export has expected rows`, combo.present.every((id) => csv.includes(id)) && combo.absent.every((id) => !csv.includes(id)));
    check(`${combo.slug} impact preview and apply receipt captured`, log.includes("Impact before Apply") && log.includes("Apply receipt") && log.includes("CSV sha256"));
    check(`${combo.slug} receipt counts both confirmed review decisions`, log.includes("2 confirmed decisions"));
    const receiptName = `decision-${combo.slug}-receipt.json`;
    const receipt = exists(receiptName) ? json(receiptName) : null;
    const receiptText = receipt ? JSON.stringify(receipt) : "";
    check(`${combo.slug} machine receipt is exact and row-free`, receipt?.confirmedDecisions === 2 && receipt?.decisions?.length === 2 && !receiptText.includes("ada@example.org") && !receiptText.includes("M-101"));
  }
  const wipeCsv = exists("decision-a-drop-confirmed-export.csv") ? read("decision-a-drop-confirmed-export.csv") : "";
  check("confirmed whole-group wipe removes both duplicate rows", wipeCsv.includes("M-103") && wipeCsv.includes("M-104") && !wipeCsv.includes("M-101") && !wipeCsv.includes("M-102"));
  check("unconfirmed whole-group wipe block captured", exists("decision-a-drop-confirmed-blocked-status.txt") && read("decision-a-drop-confirmed-blocked-status.txt").includes("would delete a whole duplicate group"));

  const moved = exists("comparison-same-list-second-run.txt") ? read("comparison-same-list-second-run.txt") : "";
  const unmoved = exists("comparison-same-list-third-run.txt") ? read("comparison-same-list-third-run.txt") : "";
  const different = exists("comparison-different-nickname.txt") ? read("comparison-different-nickname.txt") : "";
  const nicknameStatus = exists("comparison-same-list-nickname-status.txt") ? read("comparison-same-list-nickname-status.txt") : "";
  check("nickname match state is explicit", nicknameStatus.includes("Matches saved list") && nicknameStatus.includes("QA member list"));
  check("same typed nickname compares", moved.includes("Since your last check"));
  check("same typed nickname can be quiet", unmoved.includes("nothing moved"));
  check("matching headers without same nickname do not compare", !different.includes("Since your last check"));

  const privacyWire = exists("privacy-model-wire.json") ? read("privacy-model-wire.json") : "";
  const checkpoint = exists("privacy-checkpoint.json") ? read("privacy-checkpoint.json") : "";
  check("privacy wire hides rows and nickname", !privacyWire.includes("secret.person@nowhere.example") && !privacyWire.includes("Secret Person") && !privacyWire.includes("Private QA nickname"));
  check("checkpoint hides rows but keeps explicit metadata", !checkpoint.includes("secret.person@nowhere.example") && checkpoint.includes("Private QA nickname"));
  const origins = exists("privacy-network-origins.json") ? json("privacy-network-origins.json") : null;
  check("zero non-local resource origins", Array.isArray(origins?.nonLocalResourceOrigins) && origins.nonLocalResourceOrigins.length === 0);

  const manifest = exists("manifest.json") ? json("manifest.json") : null;
  check("manifest exists", Boolean(manifest));
  if (manifest?.sha256) {
    const bad = Object.entries(manifest.sha256).filter(([name, hash]) => !exists(name) || sha256(name) !== hash).map(([name]) => name);
    check("manifest hashes match artifacts", bad.length === 0, bad.length ? bad.join(", ") : `${Object.keys(manifest.sha256).length} hashes`);
  }
} catch (e) {
  check("rehearsal completed without validator exception", false, e?.message ?? String(e));
}

const ok = checks.length > 0 && checks.every((c) => c.ok);
writeReport(ok);
console.log(`\nreviewer rehearsal: ${checks.filter((c) => c.ok).length}/${checks.length} checks passed`);
process.exit(ok ? 0 : 1);
