import { extractProbeMetrics, parseSseJsonRpc, probeEndpoint, probeAll, type ProbeStage } from "../src/lib/probe-runner";
import { ProbeSpendBudget } from "../src/lib/probe-payment";

let passed = 0;
let failed = 0;
function assert(condition: boolean, label: string) {
  if (condition) passed++;
  else {
    failed++;
    console.error(`FAIL: ${label}`);
  }
}

const baseInput = {
  reachable: true,
  statusCode: 200,
  latencyMs: 400,
  bodyText: "",
  knownPriceUsd: 0,
};

// MCP JSON-RPC tools/list responses are measured by their result payload.
{
  const parsed = {
    jsonrpc: "2.0",
    id: "tools/list",
    result: {
      tools: [
        {
          name: "service_status",
          description: "Read the live service deployment status and counters.",
          inputSchema: { type: "object", properties: {} },
        },
      ],
    },
  };
  const metrics = extractProbeMetrics({ ...baseInput, parsed });
  assert(metrics.hasInputSchema, "MCP result.tools inputSchema detected");
  assert(metrics.hasDescription, "MCP result.tools description detected");
  assert(metrics.toolCount === 1, `MCP tool count 1 (got ${metrics.toolCount})`);
  assert(metrics.responseFieldCount >= 5, `MCP tool-list richness counted (got ${metrics.responseFieldCount})`);
  assert(!metrics.hasError, "MCP result is not an error");
}

// JSON-RPC errors remain errors even when HTTP 200.
{
  const parsed = { jsonrpc: "2.0", id: "x", error: { code: -32601, message: "method not found" } };
  const metrics = extractProbeMetrics({ ...baseInput, parsed });
  assert(metrics.hasError, "JSON-RPC error envelope marked errored");
}

// SSE MCP responses expose their JSON-RPC payload to the same extractor.
{
  const sse = `event: message\ndata: {"jsonrpc":"2.0","id":"x",` +
    `\ndata: "result":{"tools":[{"name":"service_status","description":"Read service status","inputSchema":{"type":"object"}}]}}` +
    `\n\n`;
  const parsed = parseSseJsonRpc(sse) as Record<string, unknown>;
  assert(parsed?.jsonrpc === "2.0", "SSE JSON-RPC envelope parsed");
  const metrics = extractProbeMetrics({ ...baseInput, parsed });
  assert(metrics.toolCount === 1, `SSE MCP tool count 1 (got ${metrics.toolCount})`);
  assert(metrics.hasInputSchema, "SSE MCP input schema detected");
}

// Existing non-MCP shapes still measure directly.
{
  const parsed = {
    tools: [
      { name: "a", description: "A useful test tool", inputSchema: { type: "object", properties: { x: { type: "string" } } } },
      { name: "b", description: "Another useful test tool", schema: { type: "object" } },
    ],
  };
  const metrics = extractProbeMetrics({ ...baseInput, parsed });
  assert(metrics.toolCount === 2, `direct tools count 2 (got ${metrics.toolCount})`);
  assert(metrics.hasInputSchema, "direct tools inputSchema detected");
}

async function checkRunnerBoundary() {
  const endpoints = [
    "http://example.test/service", "https://127.0.0.1/", "https://169.254.169.254/",
    "https://[::ffff:8.8.8.8]/", "https://user:pass@example.test/", "https://example.test:8443/",
  ];
  for (const allowPayments of [false, true]) {
    for (const endpoint of endpoints) {
      const budget = new ProbeSpendBudget();
      const stages: ProbeStage[] = [];
      const result = await probeEndpoint({ name: "boundary", endpoint }, budget, allowPayments,
        (_endpoint, stage) => stages.push(stage), true);
      assert(!result.metrics.reachable && result.metrics.hasError, `runner rejects ${endpoint}`);
      assert(result.statusCode === 0 && typeof result.error === "string", "runner returns a local boundary failure");
      assert(stages.join(",") === "checking", "runner rejects before calling or paying");
      assert(result.payment === undefined, "no payment can be exposed for a rejected endpoint");
      assert(budget.remainingAtomic === BigInt(150000), "rejected targets consume no authorization budget");
    }
  }
  const completed: string[] = [];
  const results = await probeAll(endpoints.map((endpoint) => ({ name: "boundary", endpoint })), {
    concurrency: 4, skipCache: true, onResult: (result) => completed.push(result.candidate.endpoint),
  });
  assert(results.length === endpoints.length && completed.length === endpoints.length, "parallel workers complete each rejected candidate");
  assert(results.every((result, index) => result.candidate.endpoint === endpoints[index]), "parallel results preserve input order");
}

checkRunnerBoundary().then(() => {
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exitCode = 1;
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
