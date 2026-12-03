import { lookup } from "node:dns/promises";
import type { ClientRequest, IncomingHttpHeaders, IncomingMessage } from "node:http";
import { request } from "node:https";
import { BlockList, isIP } from "node:net";

const MAX_BODY_BYTES = 256 * 1024;
const MAX_HEADER_BYTES = 16 * 1024;
const TIMEOUT_MS = 15_000;
const blocked = new BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3],
] as const) blocked.addSubnet(address, prefix, "ipv4");
const globallyRoutedV6 = new BlockList();
globallyRoutedV6.addSubnet("2000::", 3, "ipv6");
for (const [address, prefix] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]] as const) {
  blocked.addSubnet(address, prefix, "ipv6");
}

export type ProbeTarget = { endpoint: string; url: URL; address: string; family: number };
type Address = { address: string; family: number };
type FailureCode = "network" | "timeout" | "aborted" | "body-limit" | "header-limit" | "read" | "encoding";
const failureMessages: Record<FailureCode, string> = {
  network: "Could not connect to probe endpoint",
  timeout: "Probe request timed out",
  aborted: "Probe request aborted",
  "body-limit": "Probe response exceeded the body limit",
  "header-limit": "Probe response exceeded the header limit",
  read: "Could not read probe response",
  encoding: "Probe endpoint returned an unsupported content encoding",
};

/** Fixed local errors only; retain headers' metrics even when a body read fails. */
export class ProbeTransportError extends Error {
  constructor(
    public readonly code: FailureCode,
    public readonly statusCode = 0,
    public readonly latencyMs = 0,
  ) {
    super(failureMessages[code]);
    this.name = "ProbeTransportError";
  }
}

function deadline(supplied?: AbortSignal) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, TIMEOUT_MS);
  if (supplied?.aborted) abort();
  else supplied?.addEventListener("abort", abort, { once: true });
  return {
    signal: controller.signal,
    errorCode: (): "aborted" | "timeout" => supplied?.aborted && supplied.reason?.name !== "TimeoutError" ? "aborted" : "timeout",
    dispose: () => {
      clearTimeout(timer);
      supplied?.removeEventListener("abort", abort);
    },
  };
}

export async function resolveProbeTarget(
  endpoint: string,
  resolve: (hostname: string) => Promise<Address[]> = (hostname) => lookup(hostname, { all: true }),
  signal?: AbortSignal,
): Promise<ProbeTarget> {
  if (signal?.aborted) throw new ProbeTransportError(signal.reason?.name === "TimeoutError" ? "timeout" : "aborted");
  let url: URL;
  try { url = new URL(endpoint); } catch { throw new Error("Invalid endpoint URL"); }
  if (url.protocol !== "https:") throw new Error("Probe endpoints require HTTPS");
  if (url.username || url.password) throw new Error("Probe endpoint credentials are not allowed");
  if (endpoint.includes("#")) throw new Error("Probe endpoint fragments are not allowed");
  if (url.port && url.port !== "443") throw new Error("Probe endpoints require the standard HTTPS port");
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  if (/^(localhost|.+\.(localhost|local|internal))\.?$/i.test(hostname)) {
    throw new Error("Probe endpoint must use a public hostname");
  }
  const budget = deadline(signal);
  try {
    const family = isIP(hostname);
    const addresses = family ? [{ address: hostname, family }] : await new Promise<Address[]>((fulfill, reject) => {
      const abort = () => reject(new ProbeTransportError(budget.errorCode()));
      budget.signal.addEventListener("abort", abort, { once: true });
      // Check again before invoking the resolver, including a pre-aborted signal.
      Promise.resolve().then(() => {
        if (budget.signal.aborted) throw new ProbeTransportError(budget.errorCode());
        return resolve(hostname);
      }).then(fulfill, () => reject(budget.signal.aborted ? new ProbeTransportError(budget.errorCode()) :
        new Error("Probe endpoint hostname did not resolve")))
        .finally(() => budget.signal.removeEventListener("abort", abort));
    });
    if (budget.signal.aborted) throw new ProbeTransportError(budget.errorCode());
    if (!addresses.length) throw new Error("Probe endpoint hostname did not resolve");
    if (!addresses.every(({ address, family }) => isIP(address) === family && (
      family === 4 ? !blocked.check(address, "ipv4") :
      family === 6 && globallyRoutedV6.check(address, "ipv6") && !blocked.check(address, "ipv6")
    ))) throw new Error("Probe endpoint must resolve only to public addresses");
    return { endpoint, url, ...addresses[0] };
  } finally {
    budget.dispose();
  }
}

export async function readProbeBody(chunks: AsyncIterable<Buffer>): Promise<string> {
  const buffers: Buffer[] = [];
  let bytes = 0;
  try {
    for await (const chunk of chunks) {
      bytes += chunk.length;
      if (bytes > MAX_BODY_BYTES) throw new ProbeTransportError("body-limit");
      buffers.push(chunk);
    }
    return Buffer.concat(buffers, bytes).toString("utf8");
  } catch (cause) {
    throw cause instanceof ProbeTransportError ? cause : new ProbeTransportError("read");
  }
}

/** Only resolved/trusted targets belong here. The CA override is for internal tests, never request input. */
export async function requestProbeTarget(
  target: ProbeTarget,
  options: {
    method: "GET" | "POST";
    body?: Record<string, unknown>;
    headers?: Record<string, string>;
    signal?: AbortSignal;
    ca?: string | Buffer;
  },
): Promise<{ statusCode: number; headers: IncomingHttpHeaders; bodyText: string; latencyMs: number }> {
  const budget = deadline(options.signal);
  const start = Date.now();
  return new Promise((fulfill, reject) => {
    let req: ClientRequest | undefined;
    let response: IncomingMessage | undefined;
    let statusCode = 0;
    let latencyMs: number | undefined;
    let settled = false;
    const finish = (code?: FailureCode, bodyText = "") => {
      if (settled) return;
      settled = true;
      budget.signal.removeEventListener("abort", abort);
      budget.dispose();
      // Also close failed, redirected, or incomplete responses, not just the request.
      response?.destroy();
      req?.destroy();
      if (code) reject(new ProbeTransportError(code, statusCode, latencyMs ?? Date.now() - start));
      else fulfill({ statusCode, headers: response?.headers ?? {}, bodyText, latencyMs: latencyMs ?? Date.now() - start });
    };
    const abort = () => finish(budget.errorCode());
    if (budget.signal.aborted) { abort(); return; }
    budget.signal.addEventListener("abort", abort, { once: true });
    try {
      const json = options.body === undefined ? undefined : JSON.stringify(options.body);
      const headers: Record<string, string | number> = {
        "Content-Type": "application/json", Accept: "application/json, text/event-stream",
      };
      for (const [name, value] of Object.entries(options.headers ?? {})) {
        // Callers may supply payment headers, never change routing/encoding/framing.
        if (!["host", "accept-encoding", "connection", "content-length", "transfer-encoding"].includes(name.toLowerCase())) headers[name] = value;
      }
      headers.Host = target.url.host;
      headers["Accept-Encoding"] = "identity";
      headers.Connection = "close";
      if (json !== undefined) headers["Content-Length"] = Buffer.byteLength(json);
      if (budget.signal.aborted) { abort(); return; }
      req = request(target.url, {
        method: options.method, agent: false, family: target.family, autoSelectFamily: false,
        rejectUnauthorized: true, ca: options.ca, maxHeaderSize: MAX_HEADER_BYTES,
        // Original hostname remains the TLS identity and Host; no subsequent DNS lookup.
        servername: isIP(target.url.hostname.replace(/^\[|\]$/g, "")) ? undefined : target.url.hostname,
        lookup: (_hostname, _options, callback) => callback(null, target.address, target.family),
        headers,
      } as import("node:https").RequestOptions, (incoming) => {
        if (settled) { incoming.destroy(); return; }
        response = incoming;
        statusCode = incoming.statusCode ?? 0;
        latencyMs = Date.now() - start;
        if (statusCode >= 300 && statusCode < 400) { finish(); return; }
        const encoding = incoming.headers["content-encoding"];
        if (encoding !== undefined && encoding.toLowerCase() !== "identity") { finish("encoding"); return; }
        void readProbeBody(incoming).then((bodyText) => finish(undefined, bodyText), (cause) => {
          finish(cause instanceof ProbeTransportError ? cause.code : "read");
        });
      });
      req.on("error", (cause: NodeJS.ErrnoException) => {
        finish(budget.signal.aborted ? budget.errorCode() : cause.code === "HPE_HEADER_OVERFLOW" ? "header-limit" : "network");
      });
      req.end(json);
    } catch {
      finish(budget.signal.aborted ? budget.errorCode() : "network");
    }
  });
}
