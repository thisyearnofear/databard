/**
 * Convex public registry client (docs/CONVEX_REGISTRY.md).
 *
 * Read replica of the public record: published, dated, receipted findings.
 * The file store remains the compute/write authority — publish paths
 * dual-write here after their file write succeeds. Everything degrades to
 * `null`/no-op when NEXT_PUBLIC_CONVEX_URL or INGEST_SECRET is unset, so the
 * registry can ship dark.
 *
 * Uses Convex's plain HTTP API (POST /api/query, /api/mutation) instead of
 * the `convex` client package — the package is ~50MB and would blow the
 * standalone bundle budget if traced into server bundles.
 */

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

function convexUrl(): string | null {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  return url ? url.replace(/\/$/, "") : null;
}

async function callFunction(
  endpoint: "query" | "mutation",
  path: string,
  args: Record<string, unknown>,
): Promise<unknown> {
  const base = convexUrl();
  if (!base) throw new Error("NEXT_PUBLIC_CONVEX_URL not set");
  const res = await fetch(`${base}/api/${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path, args, format: "json" }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`convex ${endpoint} HTTP ${res.status}`);
  const body = (await res.json()) as { status?: string; value?: unknown; errorMessage?: string };
  if (body.status !== "success") {
    throw new Error(body.errorMessage ?? `convex ${endpoint} failed`);
  }
  return body.value;
}

/** Public read. Returns null when Convex isn't configured or unreachable. */
export async function listFindings(args?: {
  kind?: FindingKind;
  subject?: string;
  limit?: number;
  withPayload?: boolean;
}): Promise<RegistryFinding[] | null> {
  if (!convexUrl()) return null;
  try {
    return (await callFunction("query", "findings:list", args ?? {})) as RegistryFinding[];
  } catch {
    return null;
  }
}

/** Public read, single finding. Returns null when absent or unconfigured. */
export async function getFinding(
  kind: FindingKind,
  slug: string,
): Promise<RegistryFinding | null> {
  if (!convexUrl()) return null;
  try {
    return (await callFunction("query", "findings:getBySlug", { kind, slug })) as RegistryFinding | null;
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
  const key = process.env.INGEST_SECRET;
  if (!convexUrl() || !key) return false;
  try {
    await callFunction("mutation", "findings:ingest", { ingestKey: key, ...input });
    return true;
  } catch {
    return false;
  }
}
