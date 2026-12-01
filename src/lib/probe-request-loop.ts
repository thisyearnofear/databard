import { subjectHashFor } from "./probe-receipt";

export const PROBE_REQUEST_LOOP_DEPLOYMENT_BLOCK = 136803705;
export const PROBE_REQUEST_LOOP_VERSION = 1;

export type ProbeRequestLoopStatus = "queued" | "published" | "rejected" | "failed";

export interface ProbeRequestLoopRecord {
  subjectHash: `0x${string}`;
  subjectUri: string;
  endpoint?: string;
  status: ProbeRequestLoopStatus;
  statusReason?: string;
  firstRequester: string;
  requesters: string[];
  requestTxs: string[];
  firstBlock: number;
  lastBlock: number;
  firstRequestedAt: number;
  lastRequestedAt: number;
  totalRequests: number;
  attempts: number;
  evidenceFile?: string;
  evidenceUri?: string;
  contentHash?: `0x${string}`;
  evidenceHash?: `0x${string}`;
  publishTx?: `0x${string}`;
  measuredAt?: string;
  receiptSlug?: string;
  updatedAt: string;
}

export interface ProbeRequestLoopState {
  version: typeof PROBE_REQUEST_LOOP_VERSION;
  generatedAt: string;
  latestScannedBlock: number;
  records: ProbeRequestLoopRecord[];
}

export interface ParsedProbeSubject {
  protocol: "mcp" | "a2mcp";
  endpoint: string;
}

export function emptyProbeRequestLoopState(): ProbeRequestLoopState {
  return {
    version: PROBE_REQUEST_LOOP_VERSION,
    generatedAt: new Date().toISOString(),
    latestScannedBlock: PROBE_REQUEST_LOOP_DEPLOYMENT_BLOCK - 1,
    records: [],
  };
}

export function parseProbeSubjectUri(subjectUri: string): ParsedProbeSubject {
  const match = subjectUri.match(/^probe:(mcp|a2mcp):(https?:\/\/\S+)$/);
  if (!match) throw new Error("subjectUri must be probe:mcp: or probe:a2mcp: followed by an http(s) endpoint");
  try {
    new URL(match[2]);
  } catch {
    throw new Error("subjectUri endpoint is not a valid URL");
  }
  return { protocol: match[1] as "mcp" | "a2mcp", endpoint: match[2] };
}

/**
 * Validation for endpoints the automated loop is willing to measure. This is
 * deliberately stricter than the contract: the contract accepts any URI, but
 * the oracle only probes public HTTPS MCP endpoints on the standard HTTPS port.
 */
export function validateAutomatableProbeSubject(
  subjectUri: string,
  expectedSubjectHash?: `0x${string}`,
): ParsedProbeSubject {
  if (new TextEncoder().encode(subjectUri).byteLength > 512) {
    throw new Error("subjectUri exceeds the 512-byte contract limit");
  }
  if (expectedSubjectHash && subjectHashFor(subjectUri).toLowerCase() !== expectedSubjectHash.toLowerCase()) {
    throw new Error("subjectHash does not match subjectUri");
  }
  const parsed = parseProbeSubjectUri(subjectUri);
  if (parsed.protocol !== "mcp") {
    throw new Error("only MCP subjects are automatable in this version");
  }
  const url = new URL(parsed.endpoint);
  if (url.protocol !== "https:") throw new Error("automated measurement requires an https endpoint");
  if (url.username || url.password) throw new Error("endpoint credentials are not allowed");
  if (url.hash) throw new Error("endpoint fragments are not allowed");
  if (url.port && url.port !== "443") throw new Error("only the standard HTTPS port is automatable");
  if (!url.pathname || url.pathname === "/") throw new Error("endpoint must name an MCP path");
  return parsed;
}

export function upsertProbeRequestRecord(
  state: ProbeRequestLoopState,
  event: {
    subjectHash: `0x${string}`;
    subjectUri: string;
    requester: string;
    requestedAt: number;
    blockNumber: number;
    transactionHash: `0x${string}`;
  },
): ProbeRequestLoopRecord {
  const now = new Date().toISOString();
  const existing = state.records.find((record) => record.subjectHash.toLowerCase() === event.subjectHash.toLowerCase());
  if (!existing) {
    const record: ProbeRequestLoopRecord = {
      subjectHash: event.subjectHash,
      subjectUri: event.subjectUri,
      status: "queued",
      firstRequester: event.requester,
      requesters: [event.requester],
      requestTxs: [event.transactionHash],
      firstBlock: event.blockNumber,
      lastBlock: event.blockNumber,
      firstRequestedAt: event.requestedAt,
      lastRequestedAt: event.requestedAt,
      totalRequests: 1,
      attempts: 0,
      updatedAt: now,
    };
    state.records.push(record);
    return record;
  }

  const alreadyCounted = existing.requestTxs.includes(event.transactionHash);
  existing.requesters = [...new Set([...existing.requesters, event.requester])];
  existing.requestTxs = [...new Set([...existing.requestTxs, event.transactionHash])];
  existing.firstBlock = Math.min(existing.firstBlock, event.blockNumber);
  existing.lastBlock = Math.max(existing.lastBlock, event.blockNumber);
  existing.firstRequestedAt = Math.min(existing.firstRequestedAt, event.requestedAt);
  existing.lastRequestedAt = Math.max(existing.lastRequestedAt, event.requestedAt);
  if (!alreadyCounted) existing.totalRequests += 1;
  if (existing.status === "published" && event.requestedAt > (existing.measuredAt ? Date.parse(existing.measuredAt) / 1000 : 0)) {
    existing.status = "queued";
    existing.statusReason = "newer request received after publication";
  }
  existing.updatedAt = now;
  return existing;
}

export function requestStatusTone(status: ProbeRequestLoopStatus): "good" | "warn" | "bad" | "neutral" {
  if (status === "published") return "good";
  if (status === "queued") return "warn";
  if (status === "rejected") return "neutral";
  return "bad";
}
