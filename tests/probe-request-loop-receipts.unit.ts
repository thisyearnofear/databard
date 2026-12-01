import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ProbeReceiptEvidence } from "../src/lib/probe-receipt";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "databard-request-loop-test-"));
process.env.DATABARD_DATA_DIR = dataDir;

void (async () => {
  const { createProbeReceiptArtifact } = await import("../src/lib/probe-receipt");
  const { getAgentIdReceipts } = await import("../src/lib/agent-id-receipts");
  const { PROBE_REQUEST_LOOP_VERSION } = await import("../src/lib/probe-request-loop");

  const source = fs.readFileSync("public/probe/receipts/reckon-mcp-134207dfac.json", "utf8");
  const evidence = JSON.parse(source) as ProbeReceiptEvidence;
  const filename = "unit-requested-reckon-abcdef1234.json";
  const evidenceUri = `https://databard.persidian.com/api/probe/receipt-evidence/${filename}`;
  const artifact = createProbeReceiptArtifact(evidence, evidenceUri);
  const evidenceDir = path.join(dataDir, "probe-request-evidence");
  fs.mkdirSync(evidenceDir, { recursive: true });
  fs.writeFileSync(path.join(evidenceDir, filename), artifact.canonicalJson);

  const record = {
    subjectHash: artifact.contractInput.subjectHash,
    subjectUri: evidence.subject.uri,
    endpoint: evidence.subject.endpoint,
    status: "published",
    firstRequester: "0x00000000000000000000000000000000000000aa",
    requesters: ["0x00000000000000000000000000000000000000aa"],
    requestTxs: ["0xaaa"],
    firstBlock: 1,
    lastBlock: 1,
    firstRequestedAt: 1,
    lastRequestedAt: 1,
    totalRequests: 1,
    attempts: 1,
    evidenceFile: filename,
    evidenceUri,
    contentHash: artifact.contentHash,
    evidenceHash: artifact.evidenceHash,
    publishTx: "0xbbb",
    measuredAt: evidence.measurement.measuredAt,
    receiptSlug: "unit-requested-reckon",
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(dataDir, "probe-request-loop.json"), JSON.stringify({
    version: PROBE_REQUEST_LOOP_VERSION,
    generatedAt: new Date().toISOString(),
    latestScannedBlock: 1,
    records: [record],
  }));

  const receipts = await getAgentIdReceipts();
  const dynamic = receipts.find((receipt) => receipt.slug === "unit-requested-reckon");
  assert.ok(dynamic, "published request-loop receipt is merged into the Agent ID index");
  assert.equal(dynamic.evidencePath, `/api/probe/receipt-evidence/${filename}`);
  assert.equal(dynamic.hashVerified, true);
  assert.equal(dynamic.subjectHash, artifact.contractInput.subjectHash);

  console.log("probe-request-loop-receipts: dynamic evidence merge passed");
})();
