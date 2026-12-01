/**
 * Server-side Probe request-loop processor.
 *
 * Scans ProbeRequested events, validates the requested subject conservatively,
 * measures valid public HTTPS MCP endpoints without payments, writes canonical
 * evidence into the persistent data directory, and publishes the receipt with
 * the existing immutable publisher key. The contract is unchanged.
 */
import fsp from "node:fs/promises";
import path from "node:path";
import dns from "node:dns/promises";
import { isIP } from "node:net";
import {
  createPublicClient,
  createWalletClient,
  decodeEventLog,
  http,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bsc } from "viem/chains";
import registryAbi from "./probe-receipt-registry.abi.json";
import { PROBE_RECEIPT_REGISTRY_ADDRESS } from "./probe-receipt-chain";
import {
  buildProbeReceiptEvidence,
  createProbeReceiptArtifact,
} from "./probe-receipt";
import { probeEndpoint, type ProbeCandidate, type ProbeResult } from "./probe-runner";
import { scoreProbe } from "./probe-scorer";
import {
  PROBE_REQUEST_LOOP_DEPLOYMENT_BLOCK,
  upsertProbeRequestRecord,
  validateAutomatableProbeSubject,
  type ProbeRequestLoopRecord,
  type ProbeRequestLoopState,
} from "./probe-request-loop";
import {
  loadProbeRequestLoopState,
  requestEvidenceDir,
  saveProbeRequestLoopState,
} from "./probe-request-store";
import { serial } from "./serial-queue";
import { agentIdReceiptSlug } from "./agent-id-receipts";

const MAX_LOG_RANGE = 9500;
const DEFAULT_RPC = "https://bsc-rpc.publicnode.com";
const MCP_TOOLS_LIST = {
  jsonrpc: "2.0",
  id: "databard-probe-request-loop-tools-list",
  method: "tools/list",
  params: {},
};

type RpcLog = {
  blockNumber: `0x${string}`;
  transactionHash: `0x${string}`;
  data: `0x${string}`;
  topics: `0x${string}`[];
};

function readEnv(name: string, fallback = ""): string {
  return process.env[name] || fallback;
}

async function rpcCall<T>(rpcUrl: string, method: string, params: unknown[]): Promise<T> {
  const response = await fetch(rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (!response.ok) throw new Error(`BSC RPC ${method}: HTTP ${response.status}`);
  const payload = await response.json() as { result?: T; error?: { message?: string } };
  if (payload.error) throw new Error(`BSC RPC ${method}: ${payload.error.message || "RPC error"}`);
  return payload.result as T;
}

function isPrivateOrReservedIp(address: string): boolean {
  const version = isIP(address);
  if (version === 4) {
    const parts = address.split(".").map((part) => Number(part));
    const [a, b] = parts;
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      (a === 192 && b === 0 && parts[2] === 0)
    );
  }
  if (version === 6) {
    const normalized = address.toLowerCase();
    if (normalized === "::1" || normalized === "::") return true;
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true;
    if (/^fe[89ab]/.test(normalized)) return true;
    const mapped = normalized.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateOrReservedIp(mapped[1]);
  }
  return false;
}

async function assertPublicDns(endpoint: string): Promise<void> {
  const hostname = new URL(endpoint).hostname;
  let addresses: { address: string }[];
  try {
    addresses = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new Error("endpoint hostname does not resolve");
  }
  if (addresses.length === 0) throw new Error("endpoint hostname does not resolve");
  if (addresses.some(({ address }) => isPrivateOrReservedIp(address))) {
    throw new Error("endpoint resolves to a private or reserved address");
  }
}

function topicAddress(topic: string): string {
  return `0x${topic.slice(-40)}`.toLowerCase();
}

async function scanProbeRequestedEvents(
  rpcUrl: string,
  fromBlock: number,
  latestBlock: number,
): Promise<Array<{
  subjectHash: `0x${string}`;
  subjectUri: string;
  requester: string;
  requestedAt: number;
  blockNumber: number;
  transactionHash: `0x${string}`;
}>> {
  const events: Array<{
    subjectHash: `0x${string}`;
    subjectUri: string;
    requester: string;
    requestedAt: number;
    blockNumber: number;
    transactionHash: `0x${string}`;
  }> = [];

  for (let start = fromBlock; start <= latestBlock; start += MAX_LOG_RANGE + 1) {
    const end = Math.min(start + MAX_LOG_RANGE, latestBlock);
    const logs = await rpcCall<RpcLog[]>(rpcUrl, "eth_getLogs", [{
      address: PROBE_RECEIPT_REGISTRY_ADDRESS,
      topics: ["0xb48d18a26b3a8bba853f13c4f32f30cc60081c80b1125e4efbc815f6af997222"],
      fromBlock: `0x${start.toString(16)}`,
      toBlock: `0x${end.toString(16)}`,
    }]);

    for (const log of logs) {
      try {
        const decoded = decodeEventLog({
          abi: registryAbi.abi,
          data: log.data,
          topics: log.topics as [`0x${string}`, ...`0x${string}`[]],
        });
        if (decoded.eventName !== "ProbeRequested") continue;
        const args = decoded.args as unknown as {
          subjectHash: `0x${string}`;
          requester: string;
          subjectUri: string;
          requestedAt: bigint | number;
        };
        events.push({
          subjectHash: args.subjectHash,
          subjectUri: args.subjectUri,
          requester: args.requester?.toLowerCase() || topicAddress(log.topics[2]),
          requestedAt: Number(args.requestedAt),
          blockNumber: Number.parseInt(log.blockNumber, 16),
          transactionHash: log.transactionHash,
        });
      } catch {
        // A malformed or unrelated log is ignored; the scan cursor is chain truth.
      }
    }
  }
  return events;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function slugifyFilename(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "requested-mcp";
}

async function measureMcpSubject(record: ProbeRequestLoopRecord, endpoint: string): Promise<{
  evidencePath: string;
  evidenceFile: string;
  artifact: ReturnType<typeof createProbeReceiptArtifact>;
}> {
  const url = new URL(endpoint);
  const sampleCount = Math.max(1, Math.min(5, Number(process.env.PROBE_REQUEST_SAMPLE_COUNT) || 3));
  const sampleDelayMs = Math.max(0, Math.min(10_000, Number(process.env.PROBE_REQUEST_SAMPLE_DELAY_MS) || 2_000));
  const candidate: ProbeCandidate = {
    name: `Requested ${url.hostname}`,
    endpoint,
    method: "POST",
    body: MCP_TOOLS_LIST,
    knownPriceUsd: 0,
    allowRedirects: false,
  };
  const samples: ProbeResult[] = [];
  const spendRemaining = { value: 0 };

  for (let index = 0; index < sampleCount; index += 1) {
    if (index > 0) await new Promise((resolve) => setTimeout(resolve, sampleDelayMs));
    samples.push(await probeEndpoint(candidate, spendRemaining, false, undefined, true));
  }

  const successful = samples.filter((sample) => sample.metrics.reachable);
  const pool = successful.length > 0 ? successful : samples;
  const med = median(pool.map((sample) => sample.metrics.latencyMs));
  const representative = pool.reduce((best, sample) =>
    Math.abs(sample.metrics.latencyMs - med) < Math.abs(best.metrics.latencyMs - med) ? sample : best,
  );
  const measuredAt = new Date().toISOString();
  const score = scoreProbe(representative.metrics);
  const evidence = buildProbeReceiptEvidence(representative, score, {
    measuredAt,
    paymentsAllowed: false,
    subjectUri: record.subjectUri,
    samples: samples.map((sample) => ({
      latencyMs: sample.metrics.latencyMs,
      statusCode: sample.statusCode ?? null,
      reachable: sample.metrics.reachable,
      ...(sample.error ? { error: sample.error } : {}),
    })),
  });

  const evidenceBaseUrl = readEnv(
    "PROBE_RECEIPT_EVIDENCE_BASE_URL",
    "https://databard.persidian.com/api/probe/receipt-evidence",
  ).replace(/\/$/, "");
  const provisional = createProbeReceiptArtifact(evidence, "https://evidence.invalid/pending.json");
  const filename = `${slugifyFilename(url.hostname)}-${provisional.contentHash.slice(2, 12)}.json`;
  const evidenceUri = `${evidenceBaseUrl}/${filename}`;
  const artifact = createProbeReceiptArtifact(evidence, evidenceUri);
  const dir = requestEvidenceDir();
  await fsp.mkdir(dir, { recursive: true });
  const evidencePath = path.join(dir, filename);
  await fsp.writeFile(evidencePath, artifact.canonicalJson, "utf8");
  return { evidencePath, evidenceFile: filename, artifact };
}

async function publishArtifact(artifact: ReturnType<typeof createProbeReceiptArtifact>): Promise<`0x${string}`> {
  const pk = readEnv("PROBE_RECEIPTS_PUBLISHER_PK");
  if (!pk) throw new Error("PROBE_RECEIPTS_PUBLISHER_PK unavailable");
  const registry = readEnv("PROBE_RECEIPTS_REGISTRY_ADDRESS", PROBE_RECEIPT_REGISTRY_ADDRESS);
  const rpcUrl = readEnv("BSC_RPC_URL", DEFAULT_RPC);
  const transport = http(rpcUrl);
  const publicClient = createPublicClient({ chain: bsc, transport });
  const account = privateKeyToAccount(pk as `0x${string}`);
  const input = artifact.contractInput;

  await publicClient.simulateContract({
    address: registry as `0x${string}`,
    abi: registryAbi.abi,
    functionName: "publishReceipt",
    args: [input],
    account,
  });
  const wallet = createWalletClient({ account, chain: bsc, transport });
  const hash = await wallet.writeContract({
    address: registry as `0x${string}`,
    abi: registryAbi.abi,
    functionName: "publishReceipt",
    args: [input],
  });
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error(`publication transaction failed: ${hash}`);
  return hash;
}

function nextProcessableRecord(state: ProbeRequestLoopState): ProbeRequestLoopRecord | null {
  return state.records
    .filter((record) =>
      record.status === "queued" ||
      (record.status === "failed" && record.attempts < 3)
    )
    .sort((a, b) => a.firstBlock - b.firstBlock)[0] ?? null;
}

export interface ProbeRequestLoopRunResult {
  ok: boolean;
  scannedFromBlock: number;
  latestBlock: number;
  newEvents: number;
  queued: number;
  published: number;
  rejected: number;
  failed: number;
  publisherConfigured: boolean;
  processed?: {
    subjectUri: string;
    status: ProbeRequestLoopRecord["status"];
    reason?: string;
    evidenceUri?: string;
    publishTx?: string;
  };
}

export async function processProbeRequestLoop(opts: { maxSubjects?: number } = {}): Promise<ProbeRequestLoopRunResult> {
  void opts;
  return serial("probe-request-loop-process", async () => {
    const rpcUrl = readEnv("BSC_RPC_URL", DEFAULT_RPC);
    const state = await loadProbeRequestLoopState();
    const latestHex = await rpcCall<string>(rpcUrl, "eth_blockNumber", []);
    const latestBlock = Number.parseInt(latestHex, 16);
    const fromBlock = Math.max(state.latestScannedBlock + 1, PROBE_REQUEST_LOOP_DEPLOYMENT_BLOCK);

    let events: Awaited<ReturnType<typeof scanProbeRequestedEvents>> = [];
    if (fromBlock <= latestBlock) {
      events = await scanProbeRequestedEvents(rpcUrl, fromBlock, latestBlock);
      for (const event of events) upsertProbeRequestRecord(state, event);
      state.latestScannedBlock = latestBlock;
    }

    // Validation is cheap and independent of publisher configuration. It lets
    // unsupported subjects become publicly rejected instead of looking lost.
    for (const record of state.records.filter((row) => row.status === "queued")) {
      try {
        const parsed = validateAutomatableProbeSubject(record.subjectUri, record.subjectHash);
        record.endpoint = parsed.endpoint;
        delete record.statusReason;
      } catch (error) {
        record.status = "rejected";
        record.statusReason = error instanceof Error ? error.message : "unsupported subject";
        record.updatedAt = new Date().toISOString();
      }
    }
    await saveProbeRequestLoopState(state);

    const publisherConfigured = Boolean(readEnv("PROBE_RECEIPTS_PUBLISHER_PK"));
    let processed: ProbeRequestLoopRunResult["processed"];
    if (publisherConfigured) {
      const record = nextProcessableRecord(state);
      if (record) {
        record.attempts += 1;
        try {
          const parsed = validateAutomatableProbeSubject(record.subjectUri, record.subjectHash);
          await assertPublicDns(parsed.endpoint);
          const measured = await measureMcpSubject(record, parsed.endpoint);
          const publishTx = await publishArtifact(measured.artifact);
          record.status = "published";
          record.endpoint = parsed.endpoint;
          record.evidenceFile = measured.evidenceFile;
          record.evidenceUri = measured.artifact.contractInput.evidenceUri;
          record.contentHash = measured.artifact.contentHash;
          record.evidenceHash = measured.artifact.evidenceHash;
          record.publishTx = publishTx;
          record.measuredAt = measured.artifact.evidence.measurement.measuredAt;
          record.receiptSlug = `${agentIdReceiptSlug(measured.artifact.evidence.subject.name)}-${measured.artifact.contentHash.slice(2, 8)}`;
          delete record.statusReason;
          record.updatedAt = new Date().toISOString();
        } catch (error) {
          record.status = "failed";
          record.statusReason = error instanceof Error ? error.message.split("\n")[0] : "measurement or publication failed";
          record.updatedAt = new Date().toISOString();
        }
        await saveProbeRequestLoopState(state);
        processed = {
          subjectUri: record.subjectUri,
          status: record.status,
          ...(record.statusReason ? { reason: record.statusReason } : {}),
          ...(record.evidenceUri ? { evidenceUri: record.evidenceUri } : {}),
          ...(record.publishTx ? { publishTx: record.publishTx } : {}),
        };
      }
    }

    return {
      ok: true,
      scannedFromBlock: fromBlock,
      latestBlock,
      newEvents: events.length,
      queued: state.records.filter((record) => record.status === "queued").length,
      published: state.records.filter((record) => record.status === "published").length,
      rejected: state.records.filter((record) => record.status === "rejected").length,
      failed: state.records.filter((record) => record.status === "failed").length,
      publisherConfigured,
      ...(processed ? { processed } : {}),
    };
  });
}
