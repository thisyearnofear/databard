#!/usr/bin/env node
// Hard local release gate for the Anna app. It is intentionally mechanical:
// every required proof runs in one command and the result is written as a
// machine-readable artifact. External Anna actions (push/cut/submit) are NOT
// performed here.

import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const annaDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const rootDir = resolve(annaDir, "..");
const args = new Set(process.argv.slice(2));
const outPath = process.env.RELEASE_GATE_OUT || join(annaDir, "evidence/release-gate.json");
const tail = (s, n = 3000) => String(s ?? "").slice(-n);

const steps = [];
function run(name, command, commandArgs, cwd, options = {}) {
  const startedAt = new Date().toISOString();
  const t0 = Date.now();
  console.log(`\n[release-gate] ${name}`);
  const r = spawnSync(command, commandArgs, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, CI: "1" },
    maxBuffer: 12 * 1024 * 1024,
  });
  const step = {
    name,
    command: [command, ...commandArgs].join(" "),
    cwd,
    startedAt,
    finishedAt: new Date().toISOString(),
    durationMs: Date.now() - t0,
    exitCode: r.status ?? null,
    signal: r.signal ?? null,
    ok: r.status === 0,
    stdoutTail: tail(r.stdout),
    stderrTail: tail(r.stderr),
  };
  steps.push(step);
  console.log(`[release-gate] ${step.ok ? "PASS" : "FAIL"} ${name} (${step.durationMs}ms)`);
  if (!step.ok) {
    if (step.stdoutTail) console.log(step.stdoutTail);
    if (step.stderrTail) console.error(step.stderrTail);
    if (options.required !== false) finish(1);
  }
  return step;
}

function writeReport(ok) {
  mkdirSync(dirname(outPath), { recursive: true });
  const report = {
    gate: "databard-anna-release-gate",
    v: 1,
    ok,
    generatedAt: new Date().toISOString(),
    skipped: [...args].filter((a) => a.startsWith("--skip-")),
    steps,
    externalActions: "not performed — apps push/cut/submit require explicit approval",
  };
  writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(`\n[release-gate] wrote ${outPath}`);
}

function finish(code) {
  writeReport(code === 0);
  process.exit(code);
}

// Cheap fail-fast checks first.
run("regenerate scorer bundle", "node", ["scripts/build-anna-scorer.mjs"], rootDir);
run("git whitespace gate", "git", ["diff", "--check"], rootDir);
run("root typecheck", "npx", ["tsc", "--noEmit"], rootDir);
run("strict Anna manifest validation", "npx", ["anna-app", "validate", "--strict"], annaDir);
run("Anna unit/module/smoke suite", "npm", ["test"], annaDir);
if (!args.has("--skip-root")) {
  run("root unit suite", "npm", ["run", "test:unit"], rootDir);
}
if (!args.has("--skip-browser")) {
  run("Anna browser QA", "npm", ["run", "test:browser"], annaDir);
}
if (!args.has("--skip-evidence")) {
  run("reviewer evidence pack", "npm", ["run", "test:evidence"], annaDir);
}
if (!args.has("--skip-rehearsal")) {
  run("reviewer rehearsal validator", "npm", ["run", "test:rehearsal"], annaDir);
}

finish(steps.every((s) => s.ok) ? 0 : 1);
