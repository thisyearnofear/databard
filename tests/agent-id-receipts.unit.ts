import assert from "node:assert/strict";
import { agentIdReceiptSlug, getAgentIdReceipts } from "../src/lib/agent-id-receipts";

void (async () => {
  const receipts = await getAgentIdReceipts();

  assert.equal(agentIdReceiptSlug("Reckon MCP"), "reckon");
  assert.equal(agentIdReceiptSlug("MintBeacon MCP"), "mintbeacon");
  assert.equal(agentIdReceiptSlug("Moltbook MCP"), "moltbook");
  assert.deepEqual(receipts.map((receipt) => receipt.slug), ["moltbook", "pokter", "mintbeacon", "reckon"]);
  assert.equal(receipts.length, 4, "deep-check evidence is excluded from registry candidates");

  for (const receipt of receipts) {
    assert.equal(receipt.hashVerified, true, `${receipt.slug} evidence hashes verify`);
    assert.equal(receipt.evidence.measurement.sampleCount, 5, `${receipt.slug} carries five samples`);
    assert.equal(receipt.evidence.methodology.version, "2026-11-29.multi-sample.v2");
    assert.match(receipt.subjectUri, /^probe:mcp:https:\/\//);
    assert.match(receipt.contentHash, /^0x[0-9a-f]{64}$/);
    assert.match(receipt.evidenceHash, /^0x[0-9a-f]{64}$/);
    assert.match(receipt.evidencePath, /^\/probe\/receipts\/.+\.json$/);
    assert.equal(receipt.evidence.assessment.status, "healthy");
    assert.ok(receipt.evidence.methodology.caveats.some((caveat) => caveat.includes("tools/list interface response only")));
  }

  console.log("agent-id-receipts: manifest filtering, slugs, canonical hashes, samples and caveats passed");
})();
