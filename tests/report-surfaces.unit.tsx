import React from "react";
import { it } from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { ReportExampleSwitcher } from "../src/components/editions/ReportExampleSwitcher";
import { AgentHealthDemo } from "../src/components/agents/AgentHealthDemo";
import { ReportEvidenceExplorer } from "../src/components/editions/ReportEvidenceExplorer";
import { PublicationFrame, publicationStage } from "../src/components/editions/PublicationFrame";
import { createEvidenceReceipt } from "../src/lib/evidence-receipt";
import { reportEvidence } from "../src/lib/report-evidence";
import { computeEarnEdition, sponsorFocus, type EarnListing } from "../src/lib/superteam-earn";
import { AgentIdIndexView } from "../src/components/probe/AgentIdIndexView";
import { AgentIdReceiptDetailView } from "../src/components/probe/AgentIdReceiptDetailView";
import { ReportIntegrityStrip } from "../src/components/editions/ReportIntegrityStrip";
import { createProbeReceiptArtifact, type ProbeReceiptEvidence } from "../src/lib/probe-receipt";
import type { AgentIdReceipt } from "../src/lib/agent-id-receipts";
import { PaperPeel } from "../src/components/evidence/PaperPeel";
import { EvidenceLens } from "../src/components/evidence/EvidenceLens";
import { EvidenceLayerBar } from "../src/components/evidence/EvidenceLayerBar";
import pokterEvidenceJson from "../public/probe/receipts/pokter-mcp-d9d34398da.json";

it("renders a real initial report, native selectors and a matching report link", () => {
  const html = renderToStaticMarkup(<ReportExampleSwitcher examples={[{
    id: "jupiter", name: "Jupiter", href: "/earn/jupiter", observedAt: "2026-09-17T00:00:00Z",
    source: "snapshot", headline: "Fixture headline", summary: "Fixture summary",
    listings: 2, usdRewards: 50, submissions: 5, evidenceNote: "Fixture attribution",
    receiptHash: "a".repeat(64),
  }]} />);
  assert.match(html, /Fixture headline/);
  assert.match(html, /Integrity receipt/);
  assert.match(html, /Check evidence/);
  assert.match(html, /href="\/verify\?report=%2Fearn%2Fjupiter"/);
  assert.match(html, /href="\/earn\/jupiter"/);
  assert.match(html, /aria-pressed="true"/);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /Snapshot data/);
  assert.match(html, /Evidence/);
});

it("the artifact deck exposes its filing index and an x-ray proof lens", () => {
  const examples = [
    { id: "jupiter", name: "Jupiter", href: "/earn/jupiter", observedAt: "2026-09-17T00:00:00Z",
      source: "snapshot" as const, headline: "Fixture headline", summary: "Fixture summary",
      listings: 2, usdRewards: 50, submissions: 5, evidenceNote: "Fixture attribution",
      receiptHash: "a".repeat(64) },
    { id: "tensor", name: "Tensor", href: "/earn/tensor", observedAt: "2026-09-17T00:00:00Z",
      source: "snapshot" as const, headline: "Other headline", summary: "Other summary",
      listings: 3, usdRewards: 60, submissions: 6, evidenceNote: "Fixture attribution",
      receiptHash: "b".repeat(64) },
  ];
  const html = renderToStaticMarkup(<ReportExampleSwitcher examples={examples} />);
  assert.match(html, /01 \/ 02 · drag or ← →/);
  assert.match(html, /X-ray proof/);
  assert.match(html, /Fixture headline/);
  assert.match(html, /Integrity receipt/);
  assert.match(html, /aria-pressed="true"/);
});

it("PaperPeel renders collapsed with its label and content in SSR", () => {
  const html = renderToStaticMarkup(
    <PaperPeel label="Scope and limits" surface="test" section="test"><p>inside the peel</p></PaperPeel>,
  );
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /Scope and limits/);
  assert.match(html, /inside the peel/);
});

it("EvidenceLens renders the surface content and a released toggle in SSR", () => {
  const html = renderToStaticMarkup(
    <EvidenceLens surface="test" toggleLabel="X-ray proof" surfaceContent={<p>surface copy</p>} evidenceContent={<p>proof copy</p>} />,
  );
  assert.match(html, /aria-pressed="false"/);
  assert.match(html, /X-ray proof/);
  assert.match(html, /surface copy/);
  assert.match(html, /proof copy/);
});

it("EvidenceLayerBar renders the default layer pressed with key hints", () => {
  const html = renderToStaticMarkup(<EvidenceLayerBar surface="test" />);
  assert.match(html, /aria-pressed="true"[^>]*>\s*<span[^>]*>\[1\]<\/span>\s*Finding/);
  assert.match(html, /\[2\]/);
  assert.match(html, /\[3\]/);
  assert.match(html, /\[4\]/);
  assert.match(html, /Copy layer link/);
});

it("the free health example starts with explicit scope and no fabricated results", () => {
  const html = renderToStaticMarkup(<AgentHealthDemo />);
  assert.match(html, /Run a free example/);
  assert.match(html, /Sample data · no credentials · no payment/);
  assert.doesNotMatch(html, /Demo analysis ready|Recommended next step|Integrity receipt included/);
});

it("evidence views retain readable chart data, supplied ranks and integrity caveats", () => {
  const html = renderToStaticMarkup(<ReportEvidenceExplorer evidence={{
    focusName: "Jupiter", isChapter: false, listings: 2, usdRewards: 50,
    observedAt: "2026-09-17T00:00:00Z", source: "snapshot",
    race: { keys: ["Jupiter"], rows: [{ t: "May 26", Jupiter: 1 }, { t: "Jun 26", Jupiter: 2 }] },
    comparisons: [{ rank: 9, name: "Jupiter", listings: 2, usdRewards: 50, submissions: 5, liveNow: 0 }],
    receipt: createEvidenceReceipt({ resultHash: "fixture" }),
  }} />);
  assert.match(html, /Listings over time/);
  assert.match(html, /Rewards in context/);
  assert.match(html, /What is counted/);
  assert.match(html, /May 26/);
  assert.match(html, /Jun 26/);
  assert.match(html, /#9/);
  assert.match(html, /does not authenticate the issuer or prove source accuracy/);
  assert.match(html, /aria-pressed="true"/);
});

it("evidence projection retains a focus outside the leaders without changing ranks", () => {
  const listing: EarnListing = {
    id: "fixture", title: "Fixture", slug: "fixture", rewardAmount: 50, token: "USDC",
    deadline: "2026-06-01T00:00:00Z", type: "bounty", status: "CLOSED", isFeatured: false,
    agentAccess: null, sponsor: { name: "Jupiter" }, _count: { Submission: 5 },
  };
  const edition = computeEarnEdition([listing], new Date("2026-09-17T00:00:00Z"), { focus: sponsorFocus("Jupiter", "/earn/jupiter") });
  edition.sponsors = Array.from({ length: 7 }, (_, index) => ({ rank: index + 1, name: index === 6 ? "Jupiter" : `Other ${index}`, listings: 2, usdRewards: 100 - index, submissions: 5, liveNow: 0 }));
  const before = JSON.stringify(edition);
  const projected = reportEvidence(edition);
  assert.deepEqual(projected.comparisons.map((row) => row.rank), [1, 2, 3, 4, 5, 7]);
  assert.equal(projected.comparisons.at(-1)?.name, "Jupiter");
  assert.equal(projected.listings, edition.focus.listings);
  assert.equal(projected.receipt, edition.receipt);
  assert.equal(JSON.stringify(edition), before);
});

it("report integrity strips lead with scope, receipt identity and a verification path", () => {
  const listing: EarnListing = {
    id: "integrity-fixture", title: "Fixture", slug: "fixture", rewardAmount: 50, token: "USDC",
    deadline: "2026-06-01T00:00:00Z", type: "bounty", status: "CLOSED", isFeatured: false,
    agentAccess: null, sponsor: { name: "Jupiter" }, _count: { Submission: 5 },
  };
  const edition = computeEarnEdition([listing], new Date("2026-09-17T00:00:00Z"), { focus: sponsorFocus("Jupiter", "/earn/jupiter") });
  const html = renderToStaticMarkup(<ReportIntegrityStrip edition={edition} slug="jupiter" published={false} />);
  assert.match(html, /Integrity evidence/);
  assert.match(html, /Live preview/);
  assert.match(html, /Copy receipt hash/);
  assert.match(html, /Check evidence/);
  assert.match(html, /\/verify\?report=%2Fearn%2Fjupiter/);
  assert.match(html, /does not prove source truth, authenticate the issuer, or anchor/);
});

it("publication progress follows real states and never marks an uncertain payment published", () => {
  for (const state of ["signing", "confirming", "publishing", "pending"]) assert.equal(publicationStage(state), "confirm");
  for (const state of ["idle", "preparing", "review", "error"]) assert.equal(publicationStage(state), "review");
  assert.equal(publicationStage("success"), "published");
  assert.equal(publicationStage("preview"), "preview");
  const html = renderToStaticMarkup(<PublicationFrame sponsor="Jupiter" stage={publicationStage("pending")}><p>Check the existing payment</p></PublicationFrame>);
  assert.match(html, /Jupiter report/);
  assert.match(html, /aria-label="Publication progress"/);
  assert.match(html, /aria-current="step"[^>]*>[\s\S]*?Confirm/);
  assert.doesNotMatch(html, /Published<span class="sr-only"> complete/);
});

const pokterEvidence = pokterEvidenceJson as unknown as ProbeReceiptEvidence;
const pokterArtifact = createProbeReceiptArtifact(pokterEvidence, "https://databard.persidian.com/probe/receipts/pokter-mcp-d9d34398da.json");
const pokterReceipt: AgentIdReceipt = {
  slug: "pokter",
  service: "Pokter MCP",
  evidenceFile: "public/probe/receipts/pokter-mcp-d9d34398da.json",
  evidenceUri: "https://databard.persidian.com/probe/receipts/pokter-mcp-d9d34398da.json",
  evidencePath: "/probe/receipts/pokter-mcp-d9d34398da.json",
  contentHash: pokterArtifact.contentHash,
  evidenceHash: pokterArtifact.evidenceHash,
  subjectUri: pokterEvidence.subject.uri,
  subjectHash: pokterArtifact.contractInput.subjectHash,
  score: pokterArtifact.contractInput.score,
  status: pokterArtifact.contractInput.status,
  statusLabel: pokterEvidence.assessment.status,
  checkedAt: pokterArtifact.contractInput.checkedAt,
  httpStatus: 200,
  latencyMs: pokterEvidence.measurement.latencyMs,
  evidence: pokterEvidence,
  hashVerified: true,
  verification: {
    byteExactCanonical: true,
    contentHashMatches: true,
    subjectHashMatches: true,
    evidenceHashMatches: true,
    manifestFieldsMatch: true,
  },
};

it("Agent ID index leads with measured evidence, verified-registry state and honest unmeasured labels", () => {
  const html = renderToStaticMarkup(<AgentIdIndexView receipts={[pokterReceipt]} unmeasured={[{
    name: "BGOAT", href: "https://github.com/kaidilake01/bgoat-agent-id", label: "machine-readable", note: "Manifest verified; not an MCP endpoint.",
  }]} requestLoop={[{
    subjectHash: pokterArtifact.contractInput.subjectHash,
    subjectUri: pokterEvidence.subject.uri,
    endpoint: pokterEvidence.subject.endpoint,
    status: "queued",
    firstRequester: "0x00000000000000000000000000000000000000aa",
    requesters: ["0x00000000000000000000000000000000000000aa"],
    requestTxs: ["0xaaa"],
    firstBlock: 1,
    lastBlock: 1,
    firstRequestedAt: 1,
    lastRequestedAt: 1,
    totalRequests: 1,
    attempts: 0,
    updatedAt: new Date(0).toISOString(),
  }]} />);
  assert.match(html, /Which Agent ID services answer before money moves/);
  assert.match(html, /Verified registry live — receipts anchored/);
  assert.match(html, /interface-health evidence/);
  assert.match(html, /Request a Probe measurement/);
  assert.match(html, /Request loop status/);
  assert.match(html, /queued/);
  assert.match(html, /public HTTPS MCP endpoints/);
  assert.match(html, /injected-wallet fast path/);
  assert.match(html, /Binance AI Pro\/BscScan fallback/);
  assert.match(html, /hash verified/);
  assert.match(html, /BGOAT/);
  assert.match(html, /machine-readable/);
  assert.match(html, /Arbitrary reviews and owner-controlled scores are outside the design/);
});

it("Agent ID receipt detail carries hashes, samples, replication and badge evidence", () => {
  const html = renderToStaticMarkup(<AgentIdReceiptDetailView receipt={pokterReceipt} publicBase="https://databard.persidian.com" />);
  assert.match(html, /aria-label="Evidence layers"/);
  assert.match(html, /\[1\]/);
  assert.match(html, /\[4\]/);
  assert.match(html, /Copy layer link/);
  assert.match(html, /Canonical evidence JSON/);
  assert.match(html, /Hash verification/);
  assert.match(html, /subjectHash/);
  assert.match(html, /contentHash · sha256\(canonical JSON bytes\)/);
  assert.match(html, /#1 · 330ms · HTTP 200/);
  assert.match(html, /Replicate the interface check/);
  assert.match(html, /tools\/list/);
  assert.match(html, /README badge/);
  assert.match(html, /Anchoring transaction/);
  assert.match(html, /Verified registry/);
  assert.match(html, /Request a Probe measurement/);
  assert.match(html, /This receipt subject is prefilled/);
  assert.match(html, /Fast path — injected wallet/);
  assert.match(html, /no QR code, pairing code, approval, or signature/);
  assert.match(html, /copy request link/);
  assert.match(html, /zero-value/);
  assert.match(html, /no reward, compensation, payment, approval, token transfer/);
  assert.match(html, /api\/probe\/agent-id-badge\/pokter/);
  assert.match(html, /not proof of paid-output correctness|does not invoke tools/);
});
