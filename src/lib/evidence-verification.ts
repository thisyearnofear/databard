import { hashEvidence, verifyEvidenceReceipt } from "@/lib/evidence-receipt";
import {
  computeEarnEdition,
  EARN_REPORT_VERSION,
  sponsorFocus,
  UK_FOCUS,
  type EarnEdition,
  type EarnListing,
} from "@/lib/superteam-earn";

export type VerificationCheckState = "pass" | "fail" | "not-available" | "not-claimed";
export type VerificationStatus = "verified" | "integrity-only" | "mismatch" | "unverifiable" | "not-found";

export interface VerificationCheck {
  id: "payload-hash" | "result-hash" | "input-preimage" | "issuer" | "anchor";
  label: string;
  state: VerificationCheckState;
  detail: string;
}

export interface EvidenceVerificationResponse {
  ok: boolean;
  kind: "earn-report" | "receipt-json" | "receipt-hash" | "unknown";
  status: VerificationStatus;
  subject?: {
    label: string;
    href?: string;
    observedAt?: string;
    source?: string;
  };
  checks: VerificationCheck[];
  /** Receipt hashes recovered from the verified artifact, when available. */
  hashes?: { payloadHash?: string; resultHash?: string; listingsHash?: string };
  error?: string;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

export function editionResultHash(edition: EarnEdition): string {
  const { receipt: _receipt, ...withoutReceipt } = edition;
  return hashEvidence(JSON.parse(JSON.stringify(withoutReceipt)));
}

export function artifactIntegrity(edition: EarnEdition): boolean {
  return verifyEvidenceReceipt(edition.receipt) &&
    editionResultHash(edition) === edition.receipt.payload.resultHash;
}

export function receiptReportVersion(receipt: EarnEdition["receipt"]): number | null {
  const analysis = asRecord(receipt.payload.analysis);
  return typeof analysis?.reportVersion === "number" ? analysis.reportVersion : null;
}

export function receiptListingsHash(receipt: EarnEdition["receipt"]): string | null {
  const evidence = asRecord(receipt.payload.evidence);
  return typeof evidence?.listingsHash === "string" ? evidence.listingsHash : null;
}

export function replayEarnEdition({ artifact, listings }: { artifact: EarnEdition; listings: EarnListing[] }): EarnEdition {
  const generatedAt = artifact.receipt.payload.generatedAt;
  if (typeof generatedAt !== "string") throw new Error("Receipt payload does not carry generatedAt");
  const focusPath = new URL(artifact.permalink).pathname;
  const baseFocus = artifact.focus.name === UK_FOCUS.name
    ? UK_FOCUS
    : sponsorFocus(artifact.focus.name, focusPath);
  return computeEarnEdition(listings, new Date(artifact.observedAt), {
    source: artifact.source,
    observedAt: artifact.observedAt,
    requestedAt: generatedAt,
    focus: { ...baseFocus, path: focusPath },
  });
}

export function verifyEarnArtifact({
  artifact,
  listings,
  livePreview = false,
}: {
  artifact: EarnEdition;
  listings: EarnListing[] | null;
  /** True when the artifact was recomputed at verification time rather than pinned. */
  livePreview?: boolean;
}): EvidenceVerificationResponse {
  const artifactPass = artifactIntegrity(artifact);
  const listingsHash = receiptListingsHash(artifact.receipt);
  const inputState: VerificationCheckState = livePreview || !listings || !listingsHash
    ? "not-available"
    : hashEvidence(JSON.parse(JSON.stringify(listings))) === listingsHash
      ? "pass"
      : "fail";

  const version = receiptReportVersion(artifact.receipt);
  let replayState: VerificationCheckState = "not-available";
  if (!livePreview && listings && listingsHash && version === EARN_REPORT_VERSION) {
    try {
      replayState = editionResultHash(replayEarnEdition({ artifact, listings })) === artifact.receipt.payload.resultHash
        ? "pass"
        : "fail";
    } catch {
      replayState = "fail";
    }
  }

  const status: VerificationStatus = artifactPass && inputState === "pass" && replayState === "pass"
    ? "verified"
    : artifactPass && inputState !== "fail" && replayState !== "fail"
      ? "integrity-only"
      : "mismatch";

  return {
    ok: status === "verified" || status === "integrity-only",
    kind: "earn-report",
    status,
    subject: {
      label: artifact.focus.name,
      href: new URL(artifact.permalink).pathname,
      observedAt: artifact.observedAt,
      source: artifact.source,
    },
    hashes: {
      payloadHash: artifact.receipt.payloadHash,
      resultHash: typeof artifact.receipt.payload.resultHash === "string" ? artifact.receipt.payload.resultHash : undefined,
      listingsHash: listingsHash ?? undefined,
    },
    checks: [
      {
        id: "payload-hash",
        label: "Receipt payload integrity",
        state: verifyEvidenceReceipt(artifact.receipt) ? "pass" : "fail",
        detail: verifyEvidenceReceipt(artifact.receipt)
          ? "The canonical receipt payload matches its declared SHA-256 hash."
          : "The receipt payload does not match its declared SHA-256 hash.",
      },
      {
        id: "result-hash",
        label: "Computed result reproducibility",
        state: replayState,
        detail: replayState === "pass"
          ? "The same input data, subject, generation parameters, and current computation version reproduce the result hash."
          : replayState === "fail"
            ? "The available inputs and current computation version do not reproduce the result hash."
            : livePreview
              ? "This is a moving live preview recomputed at verification time; replay is only meaningful for a pinned or independently supplied artifact."
              : version !== EARN_REPORT_VERSION
                ? `This receipt uses report computation v${version ?? "unknown"}; the current service runs v${EARN_REPORT_VERSION}.`
                : "The exact input preimage is not available for replay.",
      },
      {
        id: "input-preimage",
        label: "Input data preimage",
        state: inputState,
        detail: inputState === "pass"
          ? "The available public input data matches the receipt's listings hash."
          : inputState === "fail"
            ? "The available input data does not match the receipt's listings hash."
            : livePreview
              ? "A live preview does not pin the exact input preimage; publish a dated edition or paste a pinned receipt for preimage verification."
              : "The exact input preimage is not retained for this artifact.",
      },
      {
        id: "issuer",
        label: "Issuer authentication",
        state: "not-claimed",
        detail: "This receipt format is unsigned; it does not authenticate DataBard or any issuer.",
      },
      {
        id: "anchor",
        label: "On-chain report anchor",
        state: "not-claimed",
        detail: "Ordinary Earn evidence receipts are not anchored on-chain; a publication payment receipt is not a report anchor.",
      },
    ],
  };
}

export function verifyReceiptJson(raw: string): EvidenceVerificationResponse {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      ok: false,
      kind: "receipt-json",
      status: "unverifiable",
      checks: [],
      error: "The receipt is not valid JSON.",
    };
  }

  const valid = verifyEvidenceReceipt(parsed);
  const record = asRecord(parsed);
  const payload = asRecord(record?.payload);
  const payloadEvidence = asRecord(payload?.evidence);
  const asString = (value: unknown) => (typeof value === "string" && value ? value : undefined);
  const hashes = {
    payloadHash: asString(record?.payloadHash),
    resultHash: asString(payload?.resultHash),
    listingsHash: asString(payloadEvidence?.listingsHash),
  };
  return {
    ok: valid,
    kind: "receipt-json",
    status: valid ? "integrity-only" : "mismatch",
    ...(hashes.payloadHash || hashes.resultHash || hashes.listingsHash ? { hashes } : {}),
    checks: [
      {
        id: "payload-hash",
        label: "Receipt payload integrity",
        state: valid ? "pass" : "fail",
        detail: valid
          ? "The canonical receipt payload matches its declared SHA-256 hash. Input preimages were not supplied, so this is an integrity check rather than proof of source accuracy."
          : "The receipt shape or payload hash is invalid.",
      },
      {
        id: "issuer",
        label: "Issuer authentication",
        state: "not-claimed",
        detail: "This receipt format is unsigned; it does not authenticate DataBard or any issuer.",
      },
    ],
  };
}
