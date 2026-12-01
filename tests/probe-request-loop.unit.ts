import assert from "node:assert/strict";
import {
  emptyProbeRequestLoopState,
  parseProbeSubjectUri,
  upsertProbeRequestRecord,
  validateAutomatableProbeSubject,
} from "../src/lib/probe-request-loop";
import { subjectHashFor } from "../src/lib/probe-receipt";

const subjectUri = "probe:mcp:https://example.ai/api/mcp";
const subjectHash = subjectHashFor(subjectUri);

assert.deepEqual(parseProbeSubjectUri(subjectUri), {
  protocol: "mcp",
  endpoint: "https://example.ai/api/mcp",
});
assert.deepEqual(validateAutomatableProbeSubject(subjectUri, subjectHash), {
  protocol: "mcp",
  endpoint: "https://example.ai/api/mcp",
});
assert.throws(
  () => validateAutomatableProbeSubject("probe:a2mcp:https://example.ai/api/mcp"),
  /only MCP subjects/,
);
assert.throws(
  () => validateAutomatableProbeSubject("probe:mcp:http://example.ai/api/mcp"),
  /https endpoint/,
);
assert.throws(
  () => validateAutomatableProbeSubject("probe:mcp:https://user:pass@example.ai/api/mcp"),
  /credentials/,
);
assert.throws(
  () => validateAutomatableProbeSubject("probe:mcp:https://example.ai:8443/api/mcp"),
  /standard HTTPS port/,
);
assert.throws(
  () => validateAutomatableProbeSubject(subjectUri, subjectHashFor("probe:mcp:https://other.ai/mcp")),
  /does not match/,
);

const state = emptyProbeRequestLoopState();
upsertProbeRequestRecord(state, {
  subjectHash,
  subjectUri,
  requester: "0x00000000000000000000000000000000000000aa",
  requestedAt: 100,
  blockNumber: 10,
  transactionHash: "0xaaa",
});
upsertProbeRequestRecord(state, {
  subjectHash,
  subjectUri,
  requester: "0x00000000000000000000000000000000000000bb",
  requestedAt: 120,
  blockNumber: 12,
  transactionHash: "0xbbb",
});
assert.equal(state.records.length, 1);
assert.equal(state.records[0].status, "queued");
assert.equal(state.records[0].totalRequests, 2);
assert.equal(state.records[0].requesters.length, 2);
assert.equal(state.records[0].firstRequestedAt, 100);
assert.equal(state.records[0].lastRequestedAt, 120);

state.records[0].status = "published";
state.records[0].measuredAt = new Date(100_000).toISOString();
upsertProbeRequestRecord(state, {
  subjectHash,
  subjectUri,
  requester: "0x00000000000000000000000000000000000000cc",
  requestedAt: 200,
  blockNumber: 20,
  transactionHash: "0xccc",
});
assert.equal(state.records[0].status, "queued", "a newer request re-queues a published subject");
assert.match(state.records[0].statusReason || "", /newer request/);

console.log("probe-request-loop: subject validation and lifecycle merge passed");
