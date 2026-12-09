/**
 * Route-pair transition registry for the Evidence Instrument.
 *
 * Navigation between surfaces is semantic (`home → report`, `report → verify`),
 * not decorative: the veil that plays encodes what the destination *is* in the
 * evidence loop — a scan for verification, a peel for opening an artifact, a
 * resolve for returning to the record.
 */

export type EvidenceTransitionKind =
  | "dither-resolve"
  | "receipt-scan"
  | "agent-scan"
  | "paper-peel"
  | "none";

export type EvidenceSurfaceId =
  | "home"
  | "reports-index"
  | "report-detail"
  | "verify"
  | "agents"
  | "probe"
  | "connect"
  | "other";

export function surfaceForPath(pathname: string): EvidenceSurfaceId {
  if (pathname === "/") return "home";
  if (pathname === "/earn") return "reports-index";
  if (pathname.startsWith("/earn/") || pathname === "/superteam") return "report-detail";
  if (pathname.startsWith("/verify")) return "verify";
  if (pathname === "/agents") return "agents";
  if (pathname.startsWith("/probe")) return "probe";
  if (pathname === "/protocol" || pathname === "/onchain") return "connect";
  return "other";
}

const ROUTE_PAIR_MATRIX: Partial<Record<`${EvidenceSurfaceId}->${EvidenceSurfaceId}`, EvidenceTransitionKind>> = {
  "home->report-detail": "dither-resolve",
  "home->reports-index": "dither-resolve",
  "reports-index->report-detail": "paper-peel",
  "report-detail->verify": "receipt-scan",
  "home->verify": "receipt-scan",
  "verify->report-detail": "paper-peel",
  "agents->probe": "agent-scan",
  "home->agents": "agent-scan",
  "probe->verify": "receipt-scan",
  "report-detail->connect": "paper-peel",
  "home->connect": "paper-peel",
};

export function transitionForRoute(fromPathname: string, toHref: string): EvidenceTransitionKind {
  if (!toHref || toHref.startsWith("http://") || toHref.startsWith("https://") || toHref.startsWith("mailto:")) {
    return "none";
  }
  const [rawPath, rawSearch] = toHref.split("#")[0].split("?");
  if (!rawPath) return "none";
  const cleanFrom = fromPathname.split("#")[0].split("?")[0];
  const fromSurface = surfaceForPath(cleanFrom);
  const toSurface = rawSearch?.includes("start=connect") ? "connect" : surfaceForPath(rawPath);
  // Same-path query-only moves (e.g. ?layer= switches) are instant state, not
  // surface changes — unless they carry a surface-changing intent like connect.
  if (rawPath === cleanFrom && !rawSearch?.includes("start=connect")) return "none";
  return ROUTE_PAIR_MATRIX[`${fromSurface}->${toSurface}`] ?? "dither-resolve";
}

export function isInternalTransitionHref(href: string): boolean {
  if (!href.startsWith("/")) return false;
  if (href.startsWith("//")) return false;
  if (href.startsWith("/api/")) return false;
  return true;
}
