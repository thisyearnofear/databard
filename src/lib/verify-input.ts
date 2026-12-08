export type VerificationInputKind =
  | "solana-transaction"
  | "earn-report"
  | "evidence-receipt-json"
  | "evidence-hash"
  | "unknown";

export function classifyVerificationInput(raw: string): { kind: VerificationInputKind; value: string } {
  const value = raw.trim();
  if (!value) return { kind: "unknown", value };

  if (/^[a-f0-9]{64}$/i.test(value)) {
    return { kind: "evidence-hash", value: value.toLowerCase() };
  }

  if (/^[1-9A-HJ-NP-Za-km-z]{64,96}$/.test(value)) {
    return { kind: "solana-transaction", value };
  }

  try {
    const url = new URL(value);
    const match = url.pathname.match(/^\/earn\/([a-z0-9-]+)\/?$/);
    if ((url.origin === "https://databard.persidian.com" || url.hostname === "localhost") && match) {
      return { kind: "earn-report", value: match[1] };
    }
    if ((url.origin === "https://databard.persidian.com" || url.hostname === "localhost") && url.pathname.replace(/\/$/, "") === "/superteam") {
      return { kind: "earn-report", value: "superteam" };
    }
  } catch {
    const match = value.match(/^(?:\/)?earn\/([a-z0-9-]+)\/?$/);
    if (match) return { kind: "earn-report", value: match[1] };
    if (/^(?:\/)?superteam\/?$/.test(value)) return { kind: "earn-report", value: "superteam" };
  }

  if (value.startsWith("{") && value.includes("databard.evidence-receipt")) {
    return { kind: "evidence-receipt-json", value };
  }

  return { kind: "unknown", value };
}
