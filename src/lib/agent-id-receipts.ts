/**
 * Static Agent ID hackathon receipt artifacts.
 *
 * The canonical evidence bytes live in public/probe/receipts and are hashed
 * content. This loader re-verifies the byte-exact canonical JSON, contentHash,
 * subjectHash, and subject-bound evidenceHash before a receipt is presented as
 * anchorable. Deep-check artifacts are payment-correctness evidence, not
 * registry candidates, and are deliberately excluded.
 */
import { promises as fs } from "fs";
import path from "path";
import {
  createProbeReceiptArtifact,
  stableStringify,
  type ProbeReceiptEvidence,
} from "./probe-receipt";
import { loadProbeRequestLoopState, requestEvidenceDir } from "./probe-request-store";

export interface AgentIdReceiptManifestEntry {
  service: string;
  evidenceFile: string;
  evidenceUri: string;
  contentHash?: `0x${string}`;
  evidenceHash?: `0x${string}`;
  subjectUri?: string;
  subjectHash?: `0x${string}`;
  score?: number;
  status?: number;
  statusLabel?: string;
  checkedAt?: number;
  httpStatus?: number;
  latencyMs?: number;
  kind?: string;
}

interface ReceiptManifest {
  generatedAt: string;
  receipts: AgentIdReceiptManifestEntry[];
}

export interface AgentIdReceipt {
  slug: string;
  service: string;
  evidenceFile: string;
  evidenceUri: string;
  evidencePath: string;
  contentHash: `0x${string}`;
  evidenceHash: `0x${string}`;
  subjectUri: string;
  subjectHash: `0x${string}`;
  score: number;
  status: number;
  statusLabel: string;
  checkedAt: number;
  httpStatus?: number;
  latencyMs?: number;
  evidence: ProbeReceiptEvidence;
  /** True only when the hosted bytes are canonical and every hash in the manifest matches. */
  hashVerified: boolean;
  verification: {
    byteExactCanonical: boolean;
    contentHashMatches: boolean;
    subjectHashMatches: boolean;
    evidenceHashMatches: boolean;
    manifestFieldsMatch: boolean;
  };
}

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

export function agentIdReceiptSlug(service: string): string {
  return slugify(service.replace(/\s+mcp\s*$/i, ""));
}

function isRegistryCandidate(entry: AgentIdReceiptManifestEntry): boolean {
  return Boolean(
    entry.contentHash &&
      entry.evidenceHash &&
      entry.subjectUri &&
      entry.subjectHash &&
      typeof entry.score === "number" &&
      typeof entry.status === "number" &&
      typeof entry.checkedAt === "number" &&
      entry.kind !== "deep-check",
  );
}

function receiptPublicPath(evidenceFile: string): string {
  return `/${evidenceFile.replace(/^public\//, "").replaceAll("\\", "/")}`;
}

async function readReceiptEvidence(filename: string): Promise<{ raw: string; evidence: ProbeReceiptEvidence }> {
  const raw = await fs.readFile(path.join(process.cwd(), "public", "probe", "receipts", filename), "utf8");
  return { raw, evidence: JSON.parse(raw) as ProbeReceiptEvidence };
}


async function readDynamicReceiptEvidence(filename: string): Promise<{ raw: string; evidence: ProbeReceiptEvidence }> {
  const raw = await fs.readFile(path.join(requestEvidenceDir(), filename), "utf8");
  return { raw, evidence: JSON.parse(raw) as ProbeReceiptEvidence };
}

export async function getRequestLoopReceipts(): Promise<AgentIdReceipt[]> {
  try {
    const state = await loadProbeRequestLoopState();
    const rows = await Promise.all(state.records.map(async (record): Promise<AgentIdReceipt | null> => {
      if (
        record.status !== "published" ||
        !record.evidenceFile ||
        !record.evidenceUri ||
        !record.contentHash ||
        !record.evidenceHash ||
        !record.measuredAt
      ) return null;
      try {
        const { raw, evidence } = await readDynamicReceiptEvidence(record.evidenceFile);
        const artifact = createProbeReceiptArtifact(evidence, record.evidenceUri);
        const canonical = stableStringify(evidence);
        const byteExactCanonical = canonical === raw;
        const contentHashMatches = artifact.contentHash === record.contentHash;
        const subjectHashMatches = artifact.contractInput.subjectHash === record.subjectHash;
        const evidenceHashMatches = artifact.evidenceHash === record.evidenceHash;
        const manifestFieldsMatch = evidence.subject.uri === record.subjectUri;
        const hashVerified =
          byteExactCanonical && contentHashMatches && subjectHashMatches && evidenceHashMatches && manifestFieldsMatch;
        const slug = record.receiptSlug || `${agentIdReceiptSlug(evidence.subject.name)}-${artifact.contentHash.slice(2, 8)}`;
        return {
          slug,
          service: evidence.subject.name,
          evidenceFile: record.evidenceFile,
          evidenceUri: record.evidenceUri,
          evidencePath: `/api/probe/receipt-evidence/${record.evidenceFile}`,
          contentHash: artifact.contentHash,
          evidenceHash: artifact.evidenceHash,
          subjectUri: evidence.subject.uri,
          subjectHash: artifact.contractInput.subjectHash,
          score: artifact.contractInput.score,
          status: artifact.contractInput.status,
          statusLabel: evidence.assessment.status,
          checkedAt: artifact.contractInput.checkedAt,
          httpStatus: evidence.measurement.statusCode,
          latencyMs: evidence.measurement.latencyMs,
          evidence,
          hashVerified,
          verification: {
            byteExactCanonical,
            contentHashMatches,
            subjectHashMatches,
            evidenceHashMatches,
            manifestFieldsMatch,
          },
        };
      } catch {
        return null;
      }
    }));
    return rows.filter((row): row is AgentIdReceipt => row !== null);
  } catch {
    return [];
  }
}

export async function getAgentIdReceipts(): Promise<AgentIdReceipt[]> {
  const manifestRaw = await fs.readFile(path.join(process.cwd(), "public", "probe", "receipts", "manifest.json"), "utf8");
  const manifest = JSON.parse(manifestRaw) as ReceiptManifest;
  const rows = await Promise.all(
    manifest.receipts.filter(isRegistryCandidate).map(async (entry) => {
      const filename = path.basename(entry.evidenceFile);
      const { raw, evidence } = await readReceiptEvidence(filename);
      const artifact = createProbeReceiptArtifact(evidence, entry.evidenceUri);
      const canonical = stableStringify(evidence);
      const byteExactCanonical = canonical === raw;
      const contentHashMatches = artifact.contentHash === entry.contentHash;
      const subjectHashMatches = artifact.contractInput.subjectHash === entry.subjectHash;
      const evidenceHashMatches = artifact.evidenceHash === entry.evidenceHash;
      const manifestFieldsMatch =
        artifact.contractInput.score === entry.score &&
        artifact.contractInput.status === entry.status &&
        artifact.contractInput.checkedAt === entry.checkedAt &&
        evidence.subject.uri === entry.subjectUri;
      const hashVerified =
        byteExactCanonical &&
        contentHashMatches &&
        subjectHashMatches &&
        evidenceHashMatches &&
        manifestFieldsMatch;

      return {
        slug: agentIdReceiptSlug(entry.service),
        service: entry.service,
        evidenceFile: entry.evidenceFile,
        evidenceUri: entry.evidenceUri,
        evidencePath: receiptPublicPath(entry.evidenceFile),
        contentHash: artifact.contentHash,
        evidenceHash: artifact.evidenceHash,
        subjectUri: evidence.subject.uri,
        subjectHash: artifact.contractInput.subjectHash,
        score: artifact.contractInput.score,
        status: artifact.contractInput.status,
        statusLabel: evidence.assessment.status,
        checkedAt: artifact.contractInput.checkedAt,
        ...(entry.httpStatus !== undefined ? { httpStatus: entry.httpStatus } : {}),
        ...(entry.latencyMs !== undefined ? { latencyMs: entry.latencyMs } : {}),
        evidence,
        hashVerified,
        verification: {
          byteExactCanonical,
          contentHashMatches,
          subjectHashMatches,
          evidenceHashMatches,
          manifestFieldsMatch,
        },
      } satisfies AgentIdReceipt;
    }),
  );

  const dynamicRows = await getRequestLoopReceipts();
  const bySubject = new Map<string, AgentIdReceipt>();
  for (const row of [...rows, ...dynamicRows]) {
    const key = row.subjectHash.toLowerCase();
    const existing = bySubject.get(key);
    if (!existing || row.checkedAt >= existing.checkedAt) bySubject.set(key, row);
  }

  return [...bySubject.values()].sort((a, b) => b.score - a.score || a.service.localeCompare(b.service));
}

export async function getAgentIdReceipt(slug: string): Promise<AgentIdReceipt | null> {
  const receipts = await getAgentIdReceipts();
  return receipts.find((receipt) => receipt.slug === slug) ?? null;
}

export interface AgentIdUnmeasuredProject {
  name: string;
  href: string;
  label: "machine-readable" | "contract-only" | "unreachable";
  note: string;
}

/** First-cohort public inventory snapshot. These entries are deliberately not scored. */
export const AGENT_ID_UNMEASURED_PROJECTS: AgentIdUnmeasuredProject[] = [
  {
    name: "SINCOR",
    href: "https://getsincor.com",
    label: "machine-readable",
    note: "Public agent-card JSON confirmed on Nov 27; BNB-specific Agent ID service not yet proven, so no Probe quality score.",
  },
  {
    name: "BGOAT",
    href: "https://github.com/kaidilake01/bgoat-agent-id",
    label: "machine-readable",
    note: "Publishes agent.json/agent.txt instructions; machine-readable, but not an MCP endpoint Probe can measure.",
  },
  {
    name: "sqrJOBS",
    href: "https://github.com/sqrDAO/sqrJOBS",
    label: "contract-only",
    note: "Escrowed agent work board with live contract surface; no MCP service confirmed.",
  },
  {
    name: "Agent Delegate",
    href: "https://github.com/DataNinjaqe/agent-delegate",
    label: "contract-only",
    note: "Scoped delegation primitive; contract interaction can be verified later, service quality cannot be inferred.",
  },
  {
    name: "AgentTrust",
    href: "https://github.com/qwe12yuh/agenttrust",
    label: "contract-only",
    note: "Adjacent trust/reputation product; no machine service endpoint confirmed.",
  },
  {
    name: "AgentBoard — Fandybala",
    href: "https://github.com/Fandybala/agentboard",
    label: "contract-only",
    note: "Intent board with explicit interaction metric; unmeasured because contract-only.",
  },
  {
    name: "AgentBoard — IAN4JPG",
    href: "https://github.com/IAN4JPG/agentboard",
    label: "contract-only",
    note: "Micro-bounty escrow with live verified contract; unmeasured because contract-only.",
  },
  {
    name: "Agent Chain",
    href: "https://agent-chain.agency/",
    label: "unreachable",
    note: "TLS/connectivity failed from the validation machine on Nov 27; kept unreachable until independently confirmed.",
  },
];
