"use client";

import { useCallback, useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { MintRecord } from "@/lib/mint-stats";
import { DitherGradient, PixelIcon } from "@/components/dither-kit";
import { IntegrationCTA } from "@/components/IntegrationCTA";
import { workspaceHref } from "@/lib/product/workspaces";
import { classifyVerificationInput } from "@/lib/verify-input";
import type { EvidenceVerificationResponse, VerificationCheck } from "@/lib/evidence-verification";
import { EvidenceSeam, type SeamTone } from "@/components/evidence/EvidenceSeam";
import { EvidenceTrail } from "@/components/evidence/EvidenceTrail";
import { EvidenceLayerBar } from "@/components/evidence/EvidenceLayerBar";
import { useEvidenceLayer } from "@/components/evidence/useEvidenceLayer";
import { PaperPeel } from "@/components/evidence/PaperPeel";
import { EvidenceGlyphMark } from "@/components/evidence/EvidenceGlyphMark";
import { EvidenceLink } from "@/components/evidence/EvidenceLink";
import { seedFromString } from "@/lib/dither-field";
import { track } from "@/lib/track";

interface VerifyMemo {
  schemaName: string;
  healthScore: number | null;
  episodeId: string;
  reportHash: string;
  author: string;
  timestamp: string | null;
}

interface VerifyResponse {
  ok: boolean;
  error?: string;
  // Non-attestation memo path
  verifiable?: boolean;
  rawMemo?: string;
  note?: string;
  // Marketplace settlement receipt path
  settlement?: {
    wantId: string;
    personaId: string;
    buyer: string;
    priceLamports: number | null;
    manifestHash: string;
    settledAt: string | null;
  };
  // Attestation path
  network?: string;
  explorerUrl?: string;
  memo?: VerifyMemo;
  blockTime?: number | null;
  episodeAvailable?: boolean;
  recomputedHash?: string | null;
  match?: boolean | null;
  mintRecord?: MintRecord | null;
}

function truncate(value: string, head = 10, tail = 8): string {
  if (!value || value.length <= head + tail + 1) return value;
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
}

function HashRow({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex items-center justify-between gap-4 text-xs">
      <span className="text-[var(--text-muted)] shrink-0">{label}</span>
      {value ? (
        <span className="font-mono text-[var(--text)] truncate" title={value}>
          {truncate(value, 12, 12)}
        </span>
      ) : (
        <span className="text-[var(--text-muted)]">—</span>
      )}
    </div>
  );
}

function MemoFacts({ memo, blockTime }: { memo: VerifyMemo; blockTime: number | null | undefined }) {
  const when = memo.timestamp
    ? new Date(memo.timestamp).toLocaleString()
    : blockTime
    ? new Date(blockTime * 1000).toLocaleString()
    : "—";
  return (
    <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs mt-3">
      <div>
        <div className="text-[var(--text-muted)] mb-0.5">Schema</div>
        <div className="font-medium">{memo.schemaName || "—"}</div>
      </div>
      <div>
        <div className="text-[var(--text-muted)] mb-0.5">Health score</div>
        <div className="font-medium tabular-nums">
          {memo.healthScore !== null ? `${memo.healthScore}%` : "—"}
        </div>
      </div>
      <div>
        <div className="text-[var(--text-muted)] mb-0.5">Attested</div>
        <div className="font-medium">{when}</div>
      </div>
      <div>
        <div className="text-[var(--text-muted)] mb-0.5">Author</div>
        <div className="font-mono" title={memo.author}>
          {memo.author ? truncate(memo.author, 6, 6) : "—"}
        </div>
      </div>
    </div>
  );
}

function EvidenceCheckRow({ check }: { check: VerificationCheck }) {
  const tone = check.state === "pass"
    ? "text-[var(--success)]"
    : check.state === "fail"
      ? "text-[var(--danger)]"
      : "text-[var(--text-muted)]";
  return (
    <li className="flex gap-3 border-t border-[var(--border)] py-3 first:border-t-0 first:pt-0 last:pb-0">
      <span aria-hidden="true" className={`mt-0.5 font-mono text-xs ${tone}`}>
        {check.state === "pass" ? "✓" : check.state === "fail" ? "×" : "—"}
      </span>
      <div>
        <p className="text-sm font-semibold">{check.label}</p>
        <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">{check.detail}</p>
      </div>
    </li>
  );
}

const VERDICT_STAMP: Record<string, { text: string; tone: "success" | "warning" | "danger" }> = {
  verified: { text: "VERIFIED", tone: "success" },
  "integrity-only": { text: "INTEGRITY ONLY", tone: "warning" },
  mismatch: { text: "MISMATCH", tone: "danger" },
  "not-found": { text: "NOT FOUND", tone: "danger" },
  unverifiable: { text: "UNVERIFIABLE", tone: "danger" },
};

function EvidenceVerificationPanel({ result }: { result: EvidenceVerificationResponse }) {
  const [rawCopied, setRawCopied] = useState(false);
  const { layer } = useEvidenceLayer({
    surface: "verify",
    allowed: ["claim", "receipt", "raw"],
  });
  const tone = result.status === "verified"
    ? "border-[var(--success)]/40 bg-[var(--success)]/5 text-[var(--success)]"
    : result.status === "integrity-only"
      ? "border-[var(--warning)]/40 bg-[var(--warning)]/5 text-[var(--warning)]"
      : "border-[var(--danger)]/40 bg-[var(--danger)]/5 text-[var(--danger)]";
  const label = result.status === "verified"
    ? "Verified within scope"
    : result.status === "integrity-only"
      ? "Integrity verified"
      : result.status === "not-found"
        ? "Report not found"
        : result.status === "mismatch"
          ? "Evidence mismatch"
          : "Not verifiable";
  const stamp = VERDICT_STAMP[result.status] ?? VERDICT_STAMP.unverifiable;
  const rawJson = JSON.stringify(result, null, 2);

  async function copyRaw() {
    try {
      await navigator.clipboard.writeText(rawJson);
      setRawCopied(true);
      window.setTimeout(() => setRawCopied(false), 1600);
    } catch {
      setRawCopied(false);
    }
  }

  return (
    <section className="mb-8 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6" aria-label="Evidence verification result">
      <div className={`rounded-xl border px-4 py-3 ${tone}`}>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <EvidenceGlyphMark text={stamp.text} tone={stamp.tone} height={26} className="w-56 max-w-full shrink-0" />
          <p className="text-sm font-bold">{label}</p>
        </div>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          {result.status === "verified"
            ? "The available evidence checks passed. This does not prove source truth or authenticate an issuer."
            : result.status === "integrity-only"
              ? "The available integrity checks passed. Some independent evidence was unavailable — read the check rows before relying on the result."
              : result.error || "The evidence could not be verified within the supported scope."}
        </p>
      </div>
      <EvidenceLayerBar surface="verify" allowed={["claim", "receipt", "raw"]} enableKeyboard={false} className="mt-4" />

      <div hidden={layer !== "claim"}>
        {result.subject && (
          <div className="mt-4 grid gap-2 text-xs sm:grid-cols-3">
            <div><span className="text-[var(--text-muted)]">Subject</span><p className="mt-1 font-semibold">{result.subject.label}</p></div>
            <div><span className="text-[var(--text-muted)]">Observed</span><p className="mt-1 font-semibold">{result.subject.observedAt ? new Date(result.subject.observedAt).toLocaleString() : "—"}</p></div>
            <div><span className="text-[var(--text-muted)]">Source</span><p className="mt-1 font-semibold">{result.subject.source ?? "—"}</p></div>
          </div>
        )}
        {result.subject?.href && (
          <EvidenceLink href={result.subject.href} transition="paper-peel" className="mt-4 inline-flex text-xs font-medium text-[var(--accent)] hover:underline">
            Open the report →
          </EvidenceLink>
        )}
        {result.checks.length > 0 && (
          <ul className="mt-5 border-t border-[var(--border)] pt-4">
            {result.checks.map((check) => <EvidenceCheckRow key={check.id} check={check} />)}
          </ul>
        )}
        <PaperPeel
          label="What this verification does not prove"
          surface="verify"
          section="verification_limits"
          className="mt-4"
        >
          <p className="text-xs leading-relaxed text-[var(--text-muted)]">
            Artifact integrity, deterministic replay, issuer authentication, source truth, and
            on-chain anchoring are separate claims. A passed check here covers only what its row
            states; unavailable checks are labelled, never silently passed.
          </p>
        </PaperPeel>
      </div>

      <div hidden={layer !== "receipt"}>
        {result.subject && (
          <div className="mt-4 grid gap-2 text-xs sm:grid-cols-3">
            <div><span className="text-[var(--text-muted)]">Subject</span><p className="mt-1 font-semibold">{result.subject.label}</p></div>
            <div><span className="text-[var(--text-muted)]">Observed</span><p className="mt-1 font-semibold">{result.subject.observedAt ? new Date(result.subject.observedAt).toLocaleString() : "—"}</p></div>
            <div><span className="text-[var(--text-muted)]">Source</span><p className="mt-1 font-semibold">{result.subject.source ?? "—"}</p></div>
          </div>
        )}
        <dl className="mt-4 grid gap-2">
          <HashRow label="payloadHash" value={result.hashes?.payloadHash ?? null} />
          <HashRow label="resultHash" value={result.hashes?.resultHash ?? null} />
          <HashRow label="listingsHash" value={result.hashes?.listingsHash ?? null} />
        </dl>
        {result.subject?.href && (
          <EvidenceLink href={result.subject.href} transition="paper-peel" className="mt-4 inline-flex text-xs font-medium text-[var(--accent)] hover:underline">
            Open the report →
          </EvidenceLink>
        )}
      </div>

      <div hidden={layer !== "raw"}>
        <pre className="mt-4 max-h-72 overflow-auto rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4 font-mono text-xs leading-relaxed text-[var(--text-muted)]">{rawJson}</pre>
        <button
          type="button"
          onClick={copyRaw}
          className="mt-3 inline-flex min-h-11 items-center text-xs font-medium text-[var(--accent)] hover:underline"
        >
          {rawCopied ? "JSON copied" : "Copy verification JSON"}
        </button>
      </div>
    </section>
  );
}

export default function VerifyPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg)]" />}>
      <VerifyPageInner />
    </Suspense>
  );
}

function VerifyPageInner() {
  const searchParams = useSearchParams();
  const initialInput = searchParams.get("tx") ?? searchParams.get("report") ?? "";
  const [tx, setTx] = useState(initialInput);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<VerifyResponse | null>(null);
  const [evidenceResult, setEvidenceResult] = useState<EvidenceVerificationResponse | null>(null);

  const runVerify = useCallback(async (input: string) => {
    const trimmed = input.trim();
    if (!trimmed) return;
    const classified = classifyVerificationInput(trimmed);
    track("verification_start", { kind: classified.kind });
    setLoading(true);
    setResult(null);
    setEvidenceResult(null);
    try {
      if (classified.kind === "solana-transaction") {
        const res = await fetch(`/api/onchain/verify?tx=${encodeURIComponent(classified.value)}`);
        const data: VerifyResponse = await res.json();
        setResult(data);
        track("verification_result", { kind: classified.kind, result: data.ok ? "ok" : "error" });
      } else {
        const res = await fetch("/api/verify/evidence", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ input: trimmed }),
        });
        const data: EvidenceVerificationResponse = await res.json();
        setEvidenceResult(data);
        track("verification_result", { kind: classified.kind, result: data.status });
      }
    } catch {
      if (classified.kind === "solana-transaction") {
        setResult({ ok: false, error: "Could not reach the verification endpoint. Try again." });
      } else {
        setEvidenceResult({
          ok: false,
          kind: classified.kind === "evidence-receipt-json"
            ? "receipt-json"
            : classified.kind === "evidence-hash"
              ? "receipt-hash"
              : classified.kind === "earn-report"
                ? "earn-report"
                : "unknown",
          status: "unverifiable",
          checks: [],
          error: "Could not reach the evidence verification endpoint. Try again.",
        });
      }
      track("verification_result", { kind: classified.kind, result: "error" });
    } finally {
      setLoading(false);
    }
  }, []);

  // Auto-verify when arriving with ?tx= or ?report=
  useEffect(() => {
    if (initialInput) runVerify(initialInput);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const attestation = result?.ok && result.memo ? result : null;

  const seamStatus = evidenceResult?.status;
  const seamTone: SeamTone =
    seamStatus === "verified" ? "success"
    : seamStatus === "integrity-only" ? "warning"
    : seamStatus === "mismatch" || seamStatus === "not-found" || seamStatus === "unverifiable" ? "danger"
    : result && !result.ok ? "danger"
    : "accent";
  const inputHash = /^[a-f0-9]{64}$/i.test(tx.trim()) ? tx.trim().toLowerCase() : undefined;
  const seamHash = evidenceResult?.hashes?.payloadHash ?? attestation?.memo?.reportHash ?? inputHash;
  const seamSeed = seedFromString(
    `${seamStatus ?? (result ? (result.ok ? "ok" : "error") : "idle")}:${seamHash ?? tx.trim()}`,
  );

  return (
    <main className="min-h-screen bg-[var(--bg)] text-[var(--text)] px-4 py-8 relative enter-up">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-40 overflow-hidden" aria-hidden>
        <DitherGradient from="purple" direction="down" opacity={0.14} className="h-full w-full" />
      </div>

      <div className="max-w-[720px] mx-auto relative">
        <EvidenceTrail
          active="check"
          observeHref="/earn"
          computeHref={evidenceResult?.ok ? evidenceResult.subject?.href : undefined}
          computeLabel={evidenceResult?.ok && evidenceResult.subject?.label ? evidenceResult.subject.label : "Compute"}
          sealLabel={seamHash ? `receipt ${seamHash.slice(0, 8)}…${seamHash.slice(-4)}` : "Seal"}
          className="mb-6"
        />
        <div className="mb-8">
          <Link href="/" className="text-[var(--text-muted)] text-sm no-underline">
            ← Back to DataBard
          </Link>
          <h1 className="text-[28px] font-extrabold mt-4 mb-1">Check the evidence</h1>
          <p className="text-[var(--text-muted)] text-[15px]">
            Paste a DataBard report link, evidence receipt, receipt hash, or supported transaction signature.
            Verification stays within the stated evidence scope. No wallet connection is needed.
          </p>
        </div>

        {/* Input */}
        <form
          className="flex gap-3 items-stretch mb-8 flex-wrap sm:flex-nowrap"
          onSubmit={(e) => {
            e.preventDefault();
            runVerify(tx);
          }}
        >
          <label htmlFor="verification-signature" className="sr-only">Evidence input</label>
          <textarea
            id="verification-signature"
            value={tx}
            onChange={(e) => setTx(e.target.value)}
            placeholder="/earn/catoff, pasted evidence receipt JSON, receipt hash, or transaction signature"
            spellCheck={false}
            autoComplete="off"
            rows={4}
            className="flex-1 min-w-0 resize-y font-mono text-xs bg-[var(--surface)] border border-[var(--border)] rounded-xl px-4 py-3 text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] transition-colors"
          />
          <button
            type="submit"
            disabled={loading || !tx.trim()}
            className="inline-flex shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-vivid)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] disabled:pointer-events-none disabled:opacity-40"
          >
            {loading ? "Verifying…" : "Verify"}
          </button>
        </form>

        <EvidenceSeam
          height={56}
          seed={seamSeed}
          hash={seamHash}
          tone={seamTone}
          label={seamStatus ? `Verification · ${seamStatus}` : "Evidence boundary"}
        />

        {/* Loading */}
        {loading && (
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-8 text-center text-[var(--text-muted)] text-sm animate-pulse hover-depth">
            Checking the evidence and recomputing what can be recomputed…
          </div>
        )}

        {!loading && evidenceResult && <EvidenceVerificationPanel result={evidenceResult} />}

        {/* Error / not found / not an attestation (ok:false) */}
        {!loading && result && !result.ok && (
          <div className="bg-[var(--danger)]/5 border border-[var(--danger)]/30 rounded-2xl p-6">
            <p className="text-sm font-semibold text-[var(--danger)] mb-1">Verification failed</p>
            <p className="text-xs text-[var(--text-muted)]">{result.error}</p>
          </div>
        )}

        {/* Marketplace settlement receipt — a different DataBard memo kind */}
        {!loading && result?.ok && result.verifiable === false && result.settlement && (
          <div className="bg-[var(--surface)] border border-[var(--accent)]/40 rounded-2xl p-6 hover-depth">
            <div className="flex items-center gap-3 mb-1">
              <span className="w-9 h-9 rounded-full bg-[var(--accent)]/15 text-[var(--accent)] flex items-center justify-center shrink-0">
                <PixelIcon name="chain" size={16} />
              </span>
              <div>
                <p className="text-base font-bold">Marketplace settlement receipt</p>
                <p className="text-xs text-[var(--text-muted)]">{result.note}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs mt-4">
              <div>
                <div className="text-[var(--text-muted)] mb-0.5">Deal</div>
                <div className="font-mono">{result.settlement.wantId || "—"}</div>
              </div>
              <div>
                <div className="text-[var(--text-muted)] mb-0.5">Price</div>
                <div className="font-medium tabular-nums">
                  {result.settlement.priceLamports !== null
                    ? `${(result.settlement.priceLamports / 1e9).toFixed(4)} SOL`
                    : "—"}
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)] mb-0.5">Buyer</div>
                <div className="font-mono" title={result.settlement.buyer}>{truncate(result.settlement.buyer)}</div>
              </div>
              <div>
                <div className="text-[var(--text-muted)] mb-0.5">Settled</div>
                <div className="font-medium">
                  {result.settlement.settledAt ? new Date(result.settlement.settledAt).toLocaleString() : "—"}
                </div>
              </div>
            </div>
            <div className="mt-3">
              <HashRow label="Manifest hash (on-chain)" value={result.settlement.manifestHash || null} />
            </div>
            {result.explorerUrl && (
              <a
                href={result.explorerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--accent)] text-xs inline-block mt-4"
              >
                View transaction on Solana Explorer →
              </a>
            )}
          </div>
        )}

        {/* Memo exists but is not a DataBard attestation */}
        {!loading && result?.ok && result.verifiable === false && !result.settlement && (
          <div className="bg-[var(--surface)] border border-[var(--warning)]/40 rounded-2xl p-6 hover-depth">
            <p className="text-sm font-semibold text-[var(--warning)] mb-1">
              Not a DataBard attestation
            </p>
            <p className="text-xs text-[var(--text-muted)] mb-3">{result.note}</p>
            {result.rawMemo && (
              <pre className="text-xs font-mono bg-[var(--bg)] border border-[var(--border)] rounded-xl p-3 overflow-x-auto whitespace-pre-wrap break-all text-[var(--text-muted)]">
                {result.rawMemo}
              </pre>
            )}
            {result.explorerUrl && (
              <a
                href={result.explorerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--accent)] text-xs inline-block mt-3"
              >
                View transaction on Solana Explorer →
              </a>
            )}
          </div>
        )}

        {/* Attestation result */}
        {!loading && attestation?.memo && (
          <div className="flex flex-col gap-4">
            {attestation.match === true && (
              <div className="bg-[var(--success)]/5 border border-[var(--success)]/40 rounded-2xl p-6 animate-slide-up">
                <div className="flex items-center gap-3 mb-1">
                  <span className="w-9 h-9 rounded-full bg-[var(--success)]/15 text-[var(--success)] flex items-center justify-center text-lg shrink-0">
                    ✓
                  </span>
                  <div>
                    <p className="text-base font-bold text-[var(--success)]">Verified</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      Report hash matches the on-chain record
                    </p>
                  </div>
                </div>
                <MemoFacts memo={attestation.memo} blockTime={attestation.blockTime} />
              </div>
            )}

            {attestation.match === false && (
              <div className="bg-[var(--danger)]/5 border border-[var(--danger)]/40 rounded-2xl p-6 animate-slide-up">
                <div className="flex items-center gap-3 mb-1">
                  <span className="w-9 h-9 rounded-full bg-[var(--danger)]/15 text-[var(--danger)] flex items-center justify-center text-lg shrink-0">
                    ✕
                  </span>
                  <div>
                    <p className="text-base font-bold text-[var(--danger)]">Hash mismatch</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      The report does not match the on-chain record (possible tampering)
                    </p>
                  </div>
                </div>
                <MemoFacts memo={attestation.memo} blockTime={attestation.blockTime} />
              </div>
            )}

            {attestation.match === null && (
              <div className="bg-[var(--surface)] border border-[var(--warning)]/40 rounded-2xl p-6 animate-slide-up hover-depth">
                <div className="flex items-center gap-3 mb-1">
                  <span className="w-9 h-9 rounded-full bg-[var(--warning)]/15 text-[var(--warning)] flex items-center justify-center text-lg shrink-0">
                    <PixelIcon name="clock" size={16} />
                  </span>
                  <div>
                    <p className="text-base font-bold text-[var(--warning)]">
                      Attestation found — report unavailable
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      The on-chain record is permanent, but the shared report has expired locally
                      (24h TTL), so the hash can&apos;t be recomputed here.
                    </p>
                  </div>
                </div>
                <MemoFacts memo={attestation.memo} blockTime={attestation.blockTime} />
              </div>
            )}

            {/* Hash comparison + explorer */}
            <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-5 hover-depth">
              <div className="text-xs text-[var(--text-muted)] uppercase tracking-wider mb-3">
                On-chain record · {attestation.network}
              </div>
              <div className="flex flex-col gap-2">
                <HashRow label="On-chain report hash" value={attestation.memo.reportHash} />
                <HashRow
                  label="Recomputed from report"
                  value={
                    attestation.episodeAvailable
                      ? attestation.recomputedHash ?? null
                      : null
                  }
                />
                {!attestation.episodeAvailable && (
                  <p className="text-xs text-[var(--text-muted)]">
                    Recomputation requires the shared report, which is no longer cached.
                  </p>
                )}
                {attestation.mintRecord && (
                  <div className="flex items-center justify-between gap-4 text-xs">
                    <span className="text-[var(--text-muted)] shrink-0">Minted</span>
                    <span>
                      {new Date(attestation.mintRecord.createdAt).toLocaleString()} ·{" "}
                      <span className="font-mono" title={attestation.mintRecord.walletAddress}>
                        {truncate(attestation.mintRecord.walletAddress, 6, 6)}
                      </span>
                    </span>
                  </div>
                )}
              </div>
              {attestation.explorerUrl && (
                <a
                  href={attestation.explorerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[var(--accent)] text-xs inline-block mt-4"
                >
                  View transaction on Solana Explorer →
                </a>
              )}
              {attestation.memo.episodeId && attestation.episodeAvailable && (
                <Link
                  href={`/episode/${attestation.memo.episodeId}`}
                  className="text-[var(--accent)] text-xs inline-block mt-4 ml-6"
                >
                  Open the report →
                </Link>
              )}
            </div>
          </div>
        )}

        {/* How it works */}
        <div className="mt-10 bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-6 hover-depth">
          <h2 className="text-sm font-semibold mb-4">How verification works</h2>
          <ol className="flex flex-col gap-3 text-xs text-[var(--text-muted)]">
            <li className="flex gap-3">
              <span className="w-5 h-5 rounded-full bg-[var(--accent)]/15 text-[var(--accent)] flex items-center justify-center font-bold shrink-0 text-xs">
                1
              </span>
              <span>
                <span className="text-[var(--text)] font-medium">Classify the evidence</span> — a
                report link, pasted receipt, receipt hash, or supported Solana transaction signature.
                Hash-only inputs are not treated as proof by themselves.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="w-5 h-5 rounded-full bg-[var(--accent)]/15 text-[var(--accent)] flex items-center justify-center font-bold shrink-0 text-xs">
                2
              </span>
              <span>
                <span className="text-[var(--text)] font-medium">Recompute what is available</span> —
                canonical receipt hashes, retained input preimages, deterministic report replay, or
                the memo hash carried by a supported on-chain transaction.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="w-5 h-5 rounded-full bg-[var(--accent)]/15 text-[var(--accent)] flex items-center justify-center font-bold shrink-0 text-xs">
                3
              </span>
              <span>
                <span className="text-[var(--text)] font-medium">Show the evidence boundary</span> —
                integrity, replay, issuer authentication, source truth, and on-chain anchoring are
                separate claims. Unavailable checks are labelled unavailable, never silently passed.
              </span>
            </li>
          </ol>
        </div>

        {/* Conversion CTA — turn verifiers into users */}
        <div className="mt-6 bg-[var(--accent)]/5 border border-[var(--accent)]/30 rounded-2xl p-6 text-center">
          <p className="text-sm mb-4">Want this for your protocol? Run the demo or connect your source — verified health in minutes.</p>
          <IntegrationCTA source="verify_cta" connectHref={workspaceHref("/?start=connect", "protocols")} />
        </div>
      </div>
    </main>
  );
}
