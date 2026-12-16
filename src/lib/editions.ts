/**
 * Commissioned editions — pay-per-publish public accounting pages.
 *
 * A commissioned edition is a pinned, attested `EarnEdition` spotlighting one
 * Earn sponsor, published at `/earn/[slug]`. The preview is free and live —
 * what PUSD buys is the durable public object: a pinned snapshot, an evidence
 * receipt, an OG card, a permalink, and "commissioned by" attribution.
 *
 * Lifecycle: POST /api/editions → intent → PUSD transfer → verify → publish.
 * One published edition per sponsor name; republishing is a no-op so a sponsor
 * can never be double-charged for the same page.
 */
import { randomBytes } from "crypto";
import { store } from "@/lib/store";
import { ingestFinding, type IngestFindingInput } from "@/lib/convex-registry";
import { editionPricePusd } from "@/lib/pusd";
import {
  computeEarnEdition,
  loadEarnListings,
  sponsorFocus,
  type EarnEdition,
  type EarnListing,
} from "@/lib/superteam-earn";
import { hashEvidence } from "@/lib/evidence-receipt";

const INTENT_PREFIX = "edition:intent:";
const INTENT_TTL_SECONDS = 86400 * 7;
const PUB_PREFIX = "edition:pub:";
const SPONSOR_PREFIX = "edition:sponsor:";
const PUB_TTL_SECONDS = 86400 * 365 * 5; // published pages are durable artifacts

export interface EditionIntent {
  id: string;
  sponsor: string;
  slug: string;
  pricePusd: number;
  createdAt: string;
}

export interface PublishedEdition {
  slug: string;
  sponsor: string;
  paidBy: string;
  txSignature: string;
  pricePusd: number;
  payment?: {
    method: "sol" | "usdc" | "pusd";
    amountBaseUnits: string;
    decimals: number;
    network: string;
  };
  publishedAt: string;
  /** The pinned computation — the published page renders this, not live data. */
  edition: EarnEdition;
  /** Content hash of the retained exact Earn input preimage, when persistence succeeded. */
  evidenceSnapshotHash?: string;
}

export interface EarnInputSnapshot {
  format: "databard.earn-input-snapshot";
  version: 1;
  listingsHash: string;
  observedAt: string;
  source: "live" | "snapshot";
  retainedAt: string;
  listings: EarnListing[];
}

function snapshotKey(listingsHash: string): string {
  return `edition:evidence:earn-listings:${listingsHash}`;
}

/**
 * Retain the exact input preimage content-addressed by the receipt hash.
 * Persistence is confirmed by read-back; callers continue publication even
 * when this returns null because a paid edition must not be stranded by an
 * evidence-retention failure.
 */
export function retainEarnInputSnapshot(
  edition: EarnEdition,
  listings: EarnListing[],
): string | null {
  const evidence = edition.receipt.payload.evidence as { listingsHash?: unknown; observedAt?: unknown } | undefined;
  if (typeof evidence?.listingsHash !== "string" || typeof evidence.observedAt !== "string") return null;
  const normalised = JSON.parse(JSON.stringify(listings)) as EarnListing[];
  if (hashEvidence(normalised) !== evidence.listingsHash) return null;
  const snapshot: EarnInputSnapshot = {
    format: "databard.earn-input-snapshot",
    version: 1,
    listingsHash: evidence.listingsHash,
    observedAt: evidence.observedAt,
    source: edition.source,
    retainedAt: new Date().toISOString(),
    listings: normalised,
  };
  store.set(snapshotKey(evidence.listingsHash), snapshot, PUB_TTL_SECONDS);
  const readBack = store.get<EarnInputSnapshot>(snapshotKey(evidence.listingsHash));
  if (!readBack || !Array.isArray(readBack.listings)) return null;
  try {
    return hashEvidence(JSON.parse(JSON.stringify(readBack.listings))) === evidence.listingsHash
      ? evidence.listingsHash
      : null;
  } catch {
    return null;
  }
}

export function getEarnInputSnapshot(listingsHash: string): EarnInputSnapshot | null {
  if (!/^[a-f0-9]{64}$/.test(listingsHash)) return null;
  const snapshot = store.get<EarnInputSnapshot>(snapshotKey(listingsHash));
  if (!snapshot || snapshot.format !== "databard.earn-input-snapshot" || snapshot.version !== 1) return null;
  if (!Array.isArray(snapshot.listings) || snapshot.listingsHash !== listingsHash) return null;
  return snapshot;
}

export function slugifySponsor(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

/** Distinct sponsor names present in a listing set, canonical casing preserved. */
export function sponsorNames(listings: EarnListing[]): string[] {
  const seen = new Map<string, string>();
  for (const l of listings) {
    const raw = l.sponsor?.name?.trim();
    if (!raw) continue;
    const key = raw.toLowerCase();
    if (!seen.has(key)) seen.set(key, raw);
  }
  return [...seen.values()];
}

/**
 * Resolve user input to the canonical sponsor name present in the data —
 * case-insensitive exact match only, so "superteam nigeria" resolves but
 * "superteam nig" never invents a page.
 */
export function resolveSponsorName(input: string, listings: EarnListing[]): string | null {
  const q = input.trim().toLowerCase();
  if (!q) return null;
  return sponsorNames(listings).find((n) => n.toLowerCase() === q) ?? null;
}

/** Slug → canonical sponsor name, or null. Published editions resolve first. */
export async function sponsorForSlug(
  slug: string,
  listings: EarnListing[],
): Promise<{ name: string; published: PublishedEdition | null } | null> {
  const published = getPublished(slug);
  if (published) return { name: published.sponsor, published };
  const name = sponsorNames(listings).find((n) => slugifySponsor(n) === slug) ?? null;
  return name ? { name, published: null } : null;
}

export function getIntent(id: string): EditionIntent | null {
  return store.get<EditionIntent>(`${INTENT_PREFIX}${id}`);
}

/**
 * Create (or reuse) a payment intent for a sponsor. Validation is the
 * caller's job — pass the canonical name from `resolveSponsorName`.
 */
export function createIntent(sponsor: string): EditionIntent {
  const slug = slugifySponsor(sponsor);
  const existing = store.keys(INTENT_PREFIX)
    .map((k) => store.get<EditionIntent>(k))
    .find((i): i is EditionIntent => i !== null && i.slug === slug);
  if (existing) return existing;
  const intent: EditionIntent = {
    id: `int_${randomBytes(6).toString("hex")}`,
    sponsor,
    slug,
    pricePusd: editionPricePusd(),
    createdAt: new Date().toISOString(),
  };
  store.set(`${INTENT_PREFIX}${intent.id}`, intent, INTENT_TTL_SECONDS);
  return intent;
}

export function getPublished(slug: string): PublishedEdition | null {
  return store.get<PublishedEdition>(`${PUB_PREFIX}${slug}`);
}

export function publishedForSponsor(sponsor: string): PublishedEdition | null {
  const slug = store.get<string>(`${SPONSOR_PREFIX}${sponsor.toLowerCase()}`);
  return slug ? getPublished(slug) : null;
}

export function listPublished(): PublishedEdition[] {
  return store
    .keys(PUB_PREFIX)
    .map((k) => store.get<PublishedEdition>(k))
    .filter((p): p is PublishedEdition => p !== null)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

/** Resolve a user-supplied payload/result/input hash to a pinned edition when possible. */
export function findPublishedByEvidenceHash(hash: string): PublishedEdition | null {
  if (!/^[a-f0-9]{64}$/i.test(hash)) return null;
  const wanted = hash.toLowerCase();
  return listPublished().find((published) => {
    const receipt = published.edition.receipt;
    const evidence = receipt.payload.evidence as { listingsHash?: unknown } | undefined;
    return [
      receipt.payloadHash,
      receipt.payload.resultHash,
      published.evidenceSnapshotHash,
      typeof evidence?.listingsHash === "string" ? evidence.listingsHash : undefined,
    ].some((candidate) => typeof candidate === "string" && candidate.toLowerCase() === wanted);
  }) ?? null;
}

/**
 * Registry row for the Convex public registry (docs/CONVEX_REGISTRY.md).
 * Shared by the publish-time dual-write and scripts/sync-registry.mts so
 * backfilled rows are byte-identical to live-published ones.
 */
export function editionRegistryEntry(published: PublishedEdition): IngestFindingInput {
  const evidence = published.edition.receipt.payload.evidence as
    | { listingsHash?: unknown }
    | undefined;
  return {
    kind: "edition",
    slug: published.slug,
    subject: published.sponsor,
    title: `Earn edition: ${published.sponsor}`,
    computedAt: Date.parse(published.edition.observedAt || published.publishedAt),
    publishedAt: Date.parse(published.publishedAt),
    receiptHash: published.edition.receipt.payloadHash,
    sourceHash:
      typeof evidence?.listingsHash === "string"
        ? evidence.listingsHash
        : hashEvidence(published.edition),
    payload: published,
    meta: {
      sponsor: published.sponsor,
      listings: published.edition.totals.listings,
      submissions: published.edition.totals.submissions,
    },
  };
}

/**
 * Pin the computation and publish. Computes a fresh edition at publish time so
 * the page, receipt, and share copy all describe one consistent snapshot —
 * `opts.edition` injects it (tests, retries).
 */
export async function publishEdition(
  intent: EditionIntent,
  payment: { walletAddress: string; txSignature: string; details?: PublishedEdition["payment"] },
  opts: { edition?: EarnEdition } = {},
): Promise<PublishedEdition> {
  const existing = publishedForSponsor(intent.sponsor);
  if (existing) return existing;
  let edition = opts.edition ?? null;
  let inputListings: EarnListing[] | null = null;
  if (!edition) {
    // Load once and compute from that exact array. The same object becomes the
    // receipt's input hash and the retained preimage — no second upstream fetch.
    const requestedAt = new Date().toISOString();
    const loaded = await loadEarnListings(new Date(requestedAt));
    inputListings = loaded.listings;
    edition = computeEarnEdition(loaded.listings, new Date(loaded.observedAt), {
      source: loaded.source,
      observedAt: loaded.observedAt,
      requestedAt,
      focus: sponsorFocus(intent.sponsor, `/earn/${intent.slug}`),
    });
  }
  const published: PublishedEdition = {
    slug: intent.slug,
    sponsor: intent.sponsor,
    paidBy: payment.walletAddress,
    txSignature: payment.txSignature,
    pricePusd: intent.pricePusd,
    publishedAt: new Date().toISOString(),
    edition,
  };
  if (inputListings) {
    const retained = retainEarnInputSnapshot(edition, inputListings);
    if (retained) published.evidenceSnapshotHash = retained;
  }
  if (payment.details) published.payment = payment.details;
  store.set(`${PUB_PREFIX}${intent.slug}`, published, PUB_TTL_SECONDS);
  store.set(`${SPONSOR_PREFIX}${intent.sponsor.toLowerCase()}`, intent.slug, PUB_TTL_SECONDS);
  // Dual-write to the Convex public registry. No-ops when unconfigured; never throws.
  void ingestFinding(editionRegistryEntry(published));
  return published;
}
