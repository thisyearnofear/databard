import { NextResponse } from "next/server";
import { classifyVerificationInput } from "@/lib/verify-input";
import { receiptListingsHash, verifyEarnArtifact, verifyReceiptJson, type EvidenceVerificationResponse } from "@/lib/evidence-verification";
import { computeEarnEdition, loadEarnListings, sponsorFocus, UK_FOCUS } from "@/lib/superteam-earn";
import { findPublishedByEvidenceHash, getEarnInputSnapshot, getPublished, sponsorForSlug, type PublishedEdition } from "@/lib/editions";

const MAX_INPUT_CHARS = 128 * 1024;

function json(result: EvidenceVerificationResponse, status = 200) {
  return NextResponse.json(result, { status });
}

function verifyPublishedEdition(published: PublishedEdition) {
  // Pinned artifacts remain inspectable even when the upstream source is unavailable.
  // Historical editions without a retained preimage honestly report replay as unavailable.
  const listingsHash = receiptListingsHash(published.edition.receipt);
  const snapshot = listingsHash ? getEarnInputSnapshot(listingsHash) : null;
  return verifyEarnArtifact({ artifact: published.edition, listings: snapshot?.listings ?? null });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { input?: unknown } | null;
  if (!body || typeof body.input !== "string") {
    return json({
      ok: false,
      kind: "unknown",
      status: "unverifiable",
      checks: [],
      error: "Expected { input: string }.",
    }, 400);
  }
  if (body.input.length > MAX_INPUT_CHARS) {
    return json({
      ok: false,
      kind: "unknown",
      status: "unverifiable",
      checks: [],
      error: "Verification input is too large.",
    }, 413);
  }

  const classified = classifyVerificationInput(body.input);

  if (classified.kind === "evidence-receipt-json") {
    return json(verifyReceiptJson(classified.value));
  }

  if (classified.kind === "evidence-hash") {
    const publishedMatch = findPublishedByEvidenceHash(classified.value);
    if (publishedMatch) {
      const result = verifyPublishedEdition(publishedMatch);
      return json({ ...result, kind: "receipt-hash" });
    }
    return json({
      ok: false,
      kind: "receipt-hash",
      status: "unverifiable",
      checks: [{
        id: "payload-hash",
        label: "Hash-only verification",
        state: "not-available",
        detail: "The hash is well-formed, but it does not match a pinned published edition known to this service. A hash alone cannot identify a moving live preview.",
      }],
      error: "No pinned published edition matches that hash. Paste the report link or full evidence receipt.",
    }, 404);
  }

  if (classified.kind !== "earn-report") {
    return json({
      ok: false,
      kind: "unknown",
      status: "unverifiable",
      checks: [],
      error: "Paste a DataBard Earn report link or evidence receipt JSON. Solana transaction signatures use the attestation verifier.",
    }, 400);
  }

  const slug = classified.value;
  if (!/^[a-z0-9-]{1,64}$/.test(slug)) {
    return json({
      ok: false,
      kind: "earn-report",
      status: "unverifiable",
      checks: [],
      error: "Invalid report slug.",
    }, 400);
  }

  const published = getPublished(slug);
  if (published) return json(verifyPublishedEdition(published));

  const loaded = await loadEarnListings().catch(() => null);
  if (!loaded) {
    return json({
      ok: false,
      kind: "earn-report",
      status: "unverifiable",
      checks: [],
      error: "Superteam Earn data is unavailable right now.",
    }, 503);
  }

  const ukShowcase = slug === "superteam";
  const resolved = ukShowcase ? null : await sponsorForSlug(slug, loaded.listings);
  if (!ukShowcase && !resolved) {
    return json({
      ok: false,
      kind: "earn-report",
      status: "not-found",
      checks: [],
      error: "No Earn report exists for that organization slug.",
    }, 404);
  }

  const requestedAt = new Date().toISOString();
  const artifact = computeEarnEdition(loaded.listings, new Date(loaded.observedAt), {
    source: loaded.source,
    observedAt: loaded.observedAt,
    requestedAt,
    focus: ukShowcase ? UK_FOCUS : sponsorFocus(resolved!.name, `/earn/${slug}`),
  });

  return json(verifyEarnArtifact({ artifact, listings: loaded.listings, livePreview: true }));
}
