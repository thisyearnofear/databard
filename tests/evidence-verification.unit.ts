import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { classifyVerificationInput } from "../src/lib/verify-input";
import {
  artifactIntegrity,
  editionResultHash,
  replayEarnEdition,
  verifyEarnArtifact,
  verifyReceiptJson,
} from "../src/lib/evidence-verification";
import { computeEarnEdition, sponsorFocus, type EarnListing } from "../src/lib/superteam-earn";

function listing(overrides: Partial<EarnListing> = {}): EarnListing {
  return {
    id: "fixed-listing-1",
    title: "A listing",
    slug: "a-listing",
    rewardAmount: 100,
    token: "USDC",
    deadline: "2026-10-01T00:00:00Z",
    type: "bounty",
    status: "CLOSED",
    isFeatured: false,
    agentAccess: null,
    _count: { Submission: 4 },
    sponsor: { name: "Jupiter" },
    ...overrides,
  };
}

const listings = [
  listing({ id: "jupiter-1", rewardAmount: 500, _count: { Submission: 10 } }),
  listing({ id: "jupiter-2", rewardAmount: 250, _count: { Submission: 5 } }),
  listing({ id: "other-1", sponsor: { name: "Superteam Nigeria" }, rewardAmount: 50 }),
];
const artifact = computeEarnEdition(listings, new Date("2026-09-17T12:00:00Z"), {
  source: "snapshot",
  observedAt: "2026-09-17T00:00:00Z",
  requestedAt: "2026-09-17T12:00:00Z",
  focus: sponsorFocus("Jupiter", "/earn/jupiter"),
});

describe("verification input classification", () => {
  it("accepts Earn report paths and URLs without treating them as transactions", () => {
    for (const input of ["/earn/jupiter", "earn/jupiter", "https://databard.persidian.com/earn/jupiter?x=1"]) {
      assert.deepEqual(classifyVerificationInput(input), { kind: "earn-report", value: "jupiter" });
    }
    for (const input of ["/superteam", "superteam", "https://databard.persidian.com/superteam?x=1"]) {
      assert.deepEqual(classifyVerificationInput(input), { kind: "earn-report", value: "superteam" });
    }
  });

  it("accepts receipt JSON, hashes, and Solana signatures distinctly", () => {
    assert.equal(classifyVerificationInput('{"format":"databard.evidence-receipt"}').kind, "evidence-receipt-json");
    assert.equal(classifyVerificationInput("a".repeat(64)).kind, "evidence-hash");
    assert.equal(classifyVerificationInput("1".repeat(88)).kind, "solana-transaction");
    assert.equal(classifyVerificationInput("not evidence").kind, "unknown");
  });
});

describe("Earn artifact verification", () => {
  it("reproduces a same-version artifact from the exact input preimage", () => {
    assert.equal(artifactIntegrity(artifact), true);
    const replayed = replayEarnEdition({ artifact, listings });
    assert.equal(editionResultHash(replayed), artifact.receipt.payload.resultHash);
    const result = verifyEarnArtifact({ artifact, listings });
    assert.equal(result.status, "verified");
    assert.equal(result.checks.find((c) => c.id === "input-preimage")?.state, "pass");
    assert.equal(result.checks.find((c) => c.id === "result-hash")?.state, "pass");
  });

  it("reports missing preimages as integrity-only rather than failure", () => {
    const result = verifyEarnArtifact({ artifact, listings: null });
    assert.equal(result.status, "integrity-only");
    assert.equal(result.checks.find((c) => c.id === "input-preimage")?.state, "not-available");
    assert.equal(result.checks.find((c) => c.id === "issuer")?.state, "not-claimed");
    assert.equal(result.checks.find((c) => c.id === "anchor")?.state, "not-claimed");
  });

  it("does not treat a live preview recomputed at verification time as a reproducibility proof", () => {
    const result = verifyEarnArtifact({ artifact, listings, livePreview: true });
    assert.equal(result.status, "integrity-only");
    assert.equal(result.checks.find((c) => c.id === "input-preimage")?.state, "not-available");
    assert.equal(result.checks.find((c) => c.id === "result-hash")?.state, "not-available");
    assert.match(result.checks.find((c) => c.id === "result-hash")?.detail ?? "", /moving live preview/);
  });

  it("fails honestly when supplied input data does not match the receipt preimage", () => {
    const changed = [listing({ id: "changed" })];
    const result = verifyEarnArtifact({ artifact, listings: changed });
    assert.equal(result.status, "mismatch");
    assert.equal(result.checks.find((c) => c.id === "input-preimage")?.state, "fail");
  });

  it("detects result tampering even when the receipt envelope is intact", () => {
    const tampered = JSON.parse(JSON.stringify(artifact));
    tampered.focus.usdRewards += 1;
    const result = verifyEarnArtifact({ artifact: tampered, listings });
    assert.equal(result.status, "mismatch");
    assert.equal(result.checks.find((c) => c.id === "payload-hash")?.state, "pass");
  });
});

describe("receipt JSON verification", () => {
  it("verifies payload integrity without overclaiming issuer or source truth", () => {
    const result = verifyReceiptJson(JSON.stringify(artifact.receipt));
    assert.equal(result.ok, true);
    assert.equal(result.status, "integrity-only");
    assert.match(result.checks[0].detail, /integrity check/);
    assert.equal(result.checks.find((c) => c.id === "issuer")?.state, "not-claimed");
  });

  it("rejects malformed and tampered receipts", () => {
    assert.equal(verifyReceiptJson("not json").status, "unverifiable");
    const tampered = JSON.parse(JSON.stringify(artifact.receipt));
    tampered.payload.resultHash = "0".repeat(64);
    assert.equal(verifyReceiptJson(JSON.stringify(tampered)).status, "mismatch");
  });
});

console.log("evidence-verification: input classification, artifact replay, preimage honesty, tamper detection passed");
