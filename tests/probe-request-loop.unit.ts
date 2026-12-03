import assert from "node:assert/strict";
import {
  emptyProbeRequestLoopState,
  parseProbeSubjectUri,
  upsertProbeRequestRecord,
  validateAutomatableProbeSubject,
} from "../src/lib/probe-request-loop";
import { subjectHashFor } from "../src/lib/probe-receipt";
import { readReceiptBody, resolveReceiptTarget } from "../src/lib/probe-receipt-transport";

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

// Receipt transport: DNS answers are validated, literals skip lookup, bodies are bounded.
(async () => {
  const resolverCalls: string[] = [];
  const resolver = async (hostname: string) => {
    resolverCalls.push(hostname);
    return [{ address: "1.1.1.1", family: 4 }];
  };

  const target = await resolveReceiptTarget("https://example.ai/api/mcp", resolver);
  assert.equal(target.address, "1.1.1.1");
  assert.equal(target.family, 4);
  assert.equal(target.url.hostname, "example.ai");
  assert.equal(target.endpoint, "https://example.ai/api/mcp");
  assert.deepEqual(resolverCalls, ["example.ai"]);

  await assert.rejects(
    resolveReceiptTarget("https://example.ai/api/mcp", async () => [
      { address: "1.1.1.1", family: 4 },
      { address: "10.0.0.5", family: 4 },
    ]),
    /public addresses/,
    "mixed public/private answers reject",
  );
  await assert.rejects(
    resolveReceiptTarget("https://example.ai/api/mcp", async () => []),
    /did not resolve/,
  );
  await assert.rejects(
    resolveReceiptTarget("https://internal.local/mcp", resolver),
    /public hostname/,
  );

  const literalCalls: string[] = [];
  const literalResolver = async (hostname: string) => {
    literalCalls.push(hostname);
    return [{ address: "1.1.1.1", family: 4 }];
  };
  await assert.rejects(
    resolveReceiptTarget("https://[::ffff:8.8.8.8]/mcp", literalResolver),
    /public addresses/,
    "mapped IPv6 literal rejects",
  );
  await assert.rejects(
    resolveReceiptTarget("https://[fe80::1]/mcp", literalResolver),
    /public addresses/,
    "link-local literal rejects",
  );
  assert.deepEqual(literalCalls, [], "lookup is never invoked for IP literals");

  const encoded = Buffer.from("héllo wörld", "utf8");
  async function* splitChunks() {
    yield encoded.subarray(0, 3);
    yield encoded.subarray(3, 5);
    yield encoded.subarray(5);
  }
  assert.equal(await readReceiptBody(splitChunks()), "héllo wörld", "UTF-8 split across buffers decodes");

  async function* oversize() {
    for (let index = 0; index < 3; index += 1) yield Buffer.alloc(128 * 1024, 0x61);
  }
  await assert.rejects(readReceiptBody(oversize()), /body limit/, "oversize body rejects");

  console.log("probe-request-loop: subject validation and lifecycle merge passed");
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
