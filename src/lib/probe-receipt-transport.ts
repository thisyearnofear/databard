import { validateAutomatableProbeSubject } from "./probe-request-loop";
import { extractProbeMetrics, parseSseJsonRpc, type ProbeResult } from "./probe-runner";
import { ProbeTransportError, readProbeBody, requestProbeTarget, resolveProbeTarget } from "./probe-transport";

const TIMEOUT_MS = 15_000;
type Address = { address: string; family: number };
export async function resolveReceiptTarget(
  endpoint: string,
  resolve?: (hostname: string) => Promise<Address[]>,
) {
  validateAutomatableProbeSubject(`probe:mcp:${endpoint}`);
  try {
    return await resolveProbeTarget(endpoint, resolve);
  } catch (cause) {
    throw new Error(cause instanceof ProbeTransportError && cause.code === "timeout" ? `Timeout after ${TIMEOUT_MS}ms` :
      cause instanceof Error ? cause.message.replace(/^Probe /, "Receipt ") : "Receipt endpoint hostname did not resolve");
  }
}

export async function readReceiptBody(chunks: AsyncIterable<Buffer>): Promise<string> {
  try {
    return await readProbeBody(chunks);
  } catch (cause) {
    throw new Error(cause instanceof ProbeTransportError && cause.code === "body-limit" ?
      "Receipt response exceeded the body limit" : "Could not read receipt response");
  }
}

export async function probeReceiptEndpoint(
  target: Awaited<ReturnType<typeof resolveReceiptTarget>>,
  name: string,
  id: string,
): Promise<ProbeResult> {
  const body = { jsonrpc: "2.0", id, method: "tools/list", params: {} };
  const candidate = { name, endpoint: target.endpoint, method: "POST" as const, body, knownPriceUsd: 0 };
  let statusCode = 0;
  let latencyMs = 0;
  let bodyText = "";
  let error: string | undefined;
  try {
    const response = await requestProbeTarget(target, { method: "POST", body });
    statusCode = response.statusCode;
    latencyMs = response.latencyMs;
    if (statusCode < 200 || statusCode >= 300) {
      error = "Receipt endpoint returned a non-success HTTP status";
    } else {
      bodyText = response.bodyText;
    }
  } catch (cause) {
    if (cause instanceof ProbeTransportError) {
      statusCode = cause.statusCode;
      latencyMs = cause.latencyMs;
      error = statusCode !== 0 && (statusCode < 200 || statusCode >= 300) ?
        "Receipt endpoint returned a non-success HTTP status" :
        cause.code === "timeout" || cause.code === "aborted" ? `Timeout after ${TIMEOUT_MS}ms` :
        cause.code === "body-limit" ? "Receipt response exceeded the body limit" :
        cause.code === "header-limit" ? "Receipt response exceeded the header limit" :
        cause.code === "encoding" ? "Receipt endpoint returned an unsupported content encoding" :
        cause.code === "read" ? "Could not read receipt response" : "Could not connect to receipt endpoint";
    } else {
      error = "Could not connect to receipt endpoint";
    }
  }
  let parsed: unknown = null;
  try { parsed = JSON.parse(bodyText); } catch { parsed = parseSseJsonRpc(bodyText); }
  const envelope = parsed as { jsonrpc?: unknown; id?: unknown; result?: { tools?: unknown } } | null;
  if (!error && (envelope?.jsonrpc !== "2.0" || envelope.id !== id || !Array.isArray(envelope.result?.tools))) {
    error = "Receipt endpoint did not return an MCP tools/list result";
    parsed = null;
  }
  const metrics = extractProbeMetrics({
    reachable: statusCode !== 0, statusCode, latencyMs, parsed, bodyText, knownPriceUsd: 0,
  });
  if (error) metrics.hasError = true;
  return { candidate, metrics, statusCode, ...(error ? { error } : {}) };
}
