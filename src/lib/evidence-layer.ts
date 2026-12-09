/**
 * URL-addressable evidence layer state (`?layer=claim|method|receipt|raw`).
 *
 * The same four inspection depths exist on reports, verification results, and
 * Probe receipts — an agent can link `…?layer=receipt` and land on exactly the
 * evidence a human reaches with the "3" key.
 */

export const EVIDENCE_LAYERS = ["claim", "method", "receipt", "raw"] as const;
export type EvidenceLayer = (typeof EVIDENCE_LAYERS)[number];

export interface EvidenceLayerMeta {
  id: EvidenceLayer;
  key: "1" | "2" | "3" | "4";
  label: string;
  shortLabel: string;
}

export const EVIDENCE_LAYER_META: readonly EvidenceLayerMeta[] = [
  { id: "claim", key: "1", label: "Finding", shortLabel: "Finding" },
  { id: "method", key: "2", label: "Method", shortLabel: "Method" },
  { id: "receipt", key: "3", label: "Receipt", shortLabel: "Receipt" },
  { id: "raw", key: "4", label: "Raw JSON", shortLabel: "Raw" },
] as const;

export function parseEvidenceLayer(
  raw: string | null | undefined,
  allowed: readonly EvidenceLayer[] = EVIDENCE_LAYERS,
  fallback: EvidenceLayer = allowed[0] ?? "claim",
): EvidenceLayer {
  if (!raw) return fallback;
  const normalized = raw.trim().toLowerCase() as EvidenceLayer;
  return allowed.includes(normalized) ? normalized : fallback;
}

export function buildLayerHref(
  pathname: string,
  currentSearch: string,
  next: EvidenceLayer,
  defaultLayer: EvidenceLayer = "claim",
  hash = "",
): string {
  const params = new URLSearchParams(currentSearch.startsWith("?") ? currentSearch.slice(1) : currentSearch);
  if (next === defaultLayer) params.delete("layer");
  else params.set("layer", next);
  const qs = params.toString();
  return `${pathname}${qs ? `?${qs}` : ""}${hash}`;
}
