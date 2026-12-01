#!/usr/bin/env tsx
/**
 * Manual/operator runner for the Agent ID Probe request loop.
 * Scans new ProbeRequested events and processes at most one queued subject.
 * Publication occurs only when PROBE_RECEIPTS_PUBLISHER_PK is available.
 */
import fs from "node:fs";
import path from "node:path";

function loadEnvFile(filename: string, override: boolean): void {
  try {
    const text = fs.readFileSync(path.join(process.cwd(), filename), "utf8");
    for (const line of text.split("\n")) {
      const match = line.match(/^([A-Za-z0-9_]+)=(.*)$/);
      if (!match) continue;
      if (override || process.env[match[1]] === undefined) {
        process.env[match[1]] = match[2].trim().replace(/^"|"$/g, "");
      }
    }
  } catch {
    // optional local env file
  }
}

loadEnvFile(".env", false);
loadEnvFile(".env.local", true);

const { processProbeRequestLoop } = await import("../src/lib/probe-request-processor");
const result = await processProbeRequestLoop({ maxSubjects: 1 });
console.log(JSON.stringify(result, null, 2));
