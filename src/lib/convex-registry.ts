/**
 * Convex public registry client (docs/CONVEX_REGISTRY.md).
 *
 * Read replica of the public record: published, dated, receipted findings.
 * The file store remains the compute/write authority — publish paths
 * dual-write here after their file write succeeds. Everything degrades to
 * `null`/no-op when NEXT_PUBLIC_CONVEX_URL or INGEST_SECRET is unset, so the
 * registry can ship dark.
 */
import { ConvexHttpClient } from "convex/browser";
import { api } from "../../convex/_generated/api";

export type FindingKind =
  | "edition"
  | "verdict"
  | "agent_id_receipt"
  | "league_snapshot"
  | "report";

export interface RegistryFinding {
  _id?: string;
  kind: FindingKind;
  slug: string;
  subject: string;
  title: string;
  computedAt: number;
  publishedAt: number;
  receiptHash: string;
  sourceHash: string;
  attribution?: string;
  meta?: unknown;
  payload?: unknown;
}

export interface IngestFindingInput {
  kind: FindingKind;
  slug: string;
  subject: string;
  title: string;
  computedAt: number;
  publishedAt: number;
  receiptHash: string;
  sourceHash: string;
  payload: unknown;
  attribution?: string;
  meta?: unknown;
}

let client: ConvexHttpClient | null = null;

function getClient(): ConvexHttpClient | null {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!url) return null;
  if (!client) client = new ConvexHttpClient(url);
  return client;
}

/** Public read. Returns null when Convex isn't configured. */
export async function listFindings(args?: {
  kind?: FindingKind;
  subject?: string;
  limit?: number;
  withPayload?: boolean;
}): Promise<RegistryFinding[] | null> {
  const c = getClient();
  if (!c) return null;
  try {
    return (await c.query(api.findings.list, args ?? {})) as RegistryFinding[];
  } catch {
    return null;
  }
}

/** Public read, single finding. Returns null when absent or unconfigured. */
export async function getFinding(
  kind: FindingKind,
  slug: string,
): Promise<RegistryFinding | null> {
  const c = getClient();
  if (!c) return null;
  try {
    return (await c.query(api.findings.getBySlug, { kind, slug })) as RegistryFinding | null;
  } catch {
    return null;
  }
}

/**
 * Dual-write hook for publish paths. No-ops (returns false) when
 * INGEST_SECRET isn't configured; never throws — the file store write has
 * already succeeded by the time this runs.
 */
export async function ingestFinding(
  input: IngestFindingInput,
): Promise<boolean> {
  const c = getClient();
  const key = process.env.INGEST_SECRET;
  if (!c || !key) return false;
  try {
    await c.mutation(api.findings.ingest, { ingestKey: key, ...input });
    return true;
  } catch {
    return false;
  }
}
