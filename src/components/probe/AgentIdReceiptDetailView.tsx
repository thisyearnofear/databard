import Link from "next/link";
import type { AgentIdReceipt } from "@/lib/agent-id-receipts";
import { scoreDitherColor, scoreTintClass } from "@/lib/product/score-tone";
import { Gauge, PixelIcon } from "@/components/dither-kit";
import { PROBE_RECEIPT_PUBLISH_TXS, PROBE_RECEIPT_REGISTRY_URL, PROBE_RECEIPT_REGISTRY_WRITE_URL, bscscanTxUrl } from "@/lib/probe-receipt-chain";

function formatUtc(timestampSeconds: number): string {
  return new Date(timestampSeconds * 1000).toUTCString();
}

function yesNo(value: boolean): string {
  return value ? "yes" : "no";
}

export function AgentIdReceiptDetailView({
  receipt,
  publicBase,
}: {
  receipt: AgentIdReceipt;
  publicBase: string;
}) {
  const { evidence } = receipt;
  const samples = evidence.measurement.samples ?? [{
    latencyMs: evidence.measurement.latencyMs,
    statusCode: evidence.measurement.statusCode,
    reachable: evidence.measurement.reachable,
  }];
  const latencies = samples.map((sample) => sample.latencyMs);
  const minLatency = Math.min(...latencies);
  const maxLatency = Math.max(...latencies);
  const requestBody = JSON.stringify(evidence.methodology.probeRequest.body ?? {});
  const curlCommand = `curl -s -o /dev/null -w "%{http_code} %{time_total}s" -X ${evidence.methodology.probeRequest.method} ${evidence.subject.endpoint} -H "Content-Type: application/json" -d '${requestBody}'`;
  const badgeUrl = `${publicBase}/api/probe/agent-id-badge/${receipt.slug}`;
  const pageUrl = `${publicBase}/probe/agent-id/${receipt.slug}`;
  const badgeMarkdown = `[![DataBard Probe receipt](${badgeUrl})](${pageUrl})`;

  return (
    <>
      <Link href="/probe/agent-id" className="inline-flex items-center py-1.5 font-mono text-xs text-[var(--text-muted)] no-underline hover:text-[var(--text)]">
        ← Agent ID service index
      </Link>

      <section className="mt-6 border border-[var(--border)] bg-[var(--surface)] px-5 py-6" aria-labelledby="receipt-title">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--accent)]">Probe receipt · anchored on BNB Chain</p>
            <h1 id="receipt-title" className="mt-2 text-2xl font-bold tracking-tight">{receipt.service}</h1>
            <p className="mt-2 break-all font-mono text-xs text-[var(--accent)]">{evidence.subject.endpoint}</p>
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
              {evidence.measurement.sampleCount ?? 1}-sample {evidence.subject.protocol.toUpperCase()} interface-health receipt · checked {formatUtc(receipt.checkedAt)}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <Gauge value={receipt.score} color={scoreDitherColor(receipt.score)} ticks={[50, 80]} bloom="low" bloomOnHover className="w-24" />
            <p className={`mt-1 inline-block rounded-full px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em] ${scoreTintClass(receipt.score)}`}>
              {receipt.statusLabel}
            </p>
          </div>
        </div>
        <p className="mt-4 border-t border-[var(--border)] pt-4 text-sm leading-relaxed">{evidence.assessment.summary}</p>
        <div className={`mt-4 rounded border px-3 py-2 text-xs ${receipt.hashVerified ? "border-[var(--success)]/40 bg-[var(--success)]/10 text-[var(--success)]" : "border-[var(--danger)]/40 bg-[var(--danger)]/10 text-[var(--danger)]"}`}>
          {receipt.hashVerified
            ? "Evidence bytes are canonical, every manifest hash matches, and the measured receipt has been anchored in the verified registry."
            : "Evidence hash verification failed. Do not anchor this artifact until the mismatch is resolved."}
        </div>
      </section>

      <section className="mt-8" aria-labelledby="measurement">
        <h2 id="measurement" className="flex items-center gap-2 text-sm font-semibold">
          <PixelIcon name="chart" size={14} className="text-[var(--accent)]" />
          Measurement
        </h2>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            [evidence.measurement.statusCode, "http status"],
            [`${evidence.measurement.latencyMs}ms`, "median latency"],
            [`${minLatency}–${maxLatency}ms`, "sample range"],
            [evidence.metrics.toolCount ?? "—", "tools advertised"],
          ].map(([value, label]) => (
            <div key={label as string} className="border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
              <div className="font-display text-2xl font-bold tabular-nums">{value as string | number}</div>
              <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">{label as string}</div>
            </div>
          ))}
        </div>
        <div className="mt-3 border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
          <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">Samples</h3>
          <ol className="mt-2 flex flex-wrap gap-2">
            {samples.map((sample, index) => (
              <li key={index} className="rounded border border-[var(--border)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--text-muted)]">
                #{index + 1} · {sample.latencyMs}ms · {sample.reachable ? `HTTP ${sample.statusCode ?? "—"}` : "unreachable"}
              </li>
            ))}
          </ol>
          <p className="mt-3 text-[11px] leading-relaxed text-[var(--text-muted)]">
            Round-robin samples may include connection reuse within the measurement process — representative of repeat consumers,
            and still only a short-window measurement.
          </p>
        </div>
      </section>

      <section className="mt-8" aria-labelledby="score-breakdown">
        <h2 id="score-breakdown" className="text-sm font-semibold">Score breakdown</h2>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {Object.entries(evidence.score.breakdown).map(([name, value]) => (
            <div key={name} className="border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5">
              <div className="font-display text-lg font-bold tabular-nums">{value}</div>
              <div className="font-mono text-[9px] uppercase tracking-[0.12em] text-[var(--text-muted)]">{name}</div>
            </div>
          ))}
        </div>
        {evidence.score.flags.length > 0 && (
          <ul className="mt-3 flex flex-col gap-1 text-xs text-[var(--warning)]">
            {evidence.score.flags.map((flag) => <li key={flag}>{flag}</li>)}
          </ul>
        )}
      </section>

      <section className="mt-8 border border-[var(--border)] bg-[var(--surface)] px-5 py-5" aria-labelledby="verification">
        <h2 id="verification" className="flex items-center gap-2 text-sm font-semibold">
          <PixelIcon name="check" size={14} className="text-[var(--accent)]" />
          Hash verification
        </h2>
        <dl className="mt-4 grid gap-3 text-xs">
          {[
            ["subject URI", receipt.subjectUri],
            ["subjectHash", receipt.subjectHash],
            ["contentHash · sha256(canonical JSON bytes)", receipt.contentHash],
            ["evidenceHash · subject-bound commitment", receipt.evidenceHash],
          ].map(([term, value]) => (
            <div key={term as string}>
              <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">{term as string}</dt>
              <dd className="mt-1 break-all font-mono text-[11px] text-[var(--text)]">{value as string}</dd>
            </div>
          ))}
        </dl>
        <ul className="mt-4 grid gap-1 text-[11px] text-[var(--text-muted)] sm:grid-cols-2">
          <li>byte-exact canonical JSON: {yesNo(receipt.verification.byteExactCanonical)}</li>
          <li>contentHash matches: {yesNo(receipt.verification.contentHashMatches)}</li>
          <li>subjectHash matches: {yesNo(receipt.verification.subjectHashMatches)}</li>
          <li>evidenceHash matches: {yesNo(receipt.verification.evidenceHashMatches)}</li>
        </ul>
        <p className="mt-4 text-xs leading-relaxed text-[var(--text-muted)]">
          Off-chain verification: fetch the evidence bytes, canonicalize/parse them, recompute sha256 for contentHash,
          then recompute <code>keccak256(abi.encode(subjectHash, contentHash))</code>. The evidence document also embeds
          the subject URI, so cross-subject pairing is detectable. The same commitment is now anchored in the verified registry.
        </p>
        <div className="mt-4 flex flex-wrap gap-x-5">
          <a href={receipt.evidencePath} className="inline-flex min-h-11 items-center font-mono text-xs text-[var(--accent)] hover:underline">
            Inspect canonical evidence JSON →
          </a>
          {PROBE_RECEIPT_PUBLISH_TXS[receipt.slug] && (
            <a href={bscscanTxUrl(PROBE_RECEIPT_PUBLISH_TXS[receipt.slug])} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-mono text-xs text-[var(--accent)] hover:underline">
              Anchoring transaction ↗
            </a>
          )}
          <a href={PROBE_RECEIPT_REGISTRY_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-mono text-xs text-[var(--accent)] hover:underline">
            Verified registry ↗
          </a>
        </div>
      </section>

      <section className="mt-8 border border-[var(--accent)]/40 bg-[var(--accent)]/5 px-5 py-5" aria-labelledby="demand-signal">
        <h2 id="demand-signal" className="flex items-center gap-2 text-sm font-semibold">
          <PixelIcon name="wallet" size={14} className="text-[var(--accent)]" />
          Agent ID demand signal
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
          If you hold a BNB Agent ID and genuinely want a fresher or deeper Probe measurement of this service, you can
          record that demand with one zero-value <code>requestProbe</code> call. It is not a payment, approval, token
          transfer, review, vote, or endorsement; the only cost is ordinary BNB network gas.
        </p>
        <ol className="mt-4 grid gap-3 text-xs leading-relaxed text-[var(--text-muted)] sm:grid-cols-3">
          <li>
            <span className="font-medium text-[var(--text)]">1 · Open Write Contract.</span>{" "}
            <a href={PROBE_RECEIPT_REGISTRY_WRITE_URL} target="_blank" rel="noopener noreferrer" className="text-[var(--accent)] hover:underline">Open the verified registry on BscScan ↗</a>
            {" "}and connect the wallet that holds your Agent ID on BNB Smart Chain.
          </li>
          <li>
            <span className="font-medium text-[var(--text)]">2 · Paste the exact subject.</span>
            <div className="mt-2 break-all border border-[var(--border)] bg-[var(--surface)] p-2 font-mono text-[10px]">
              subjectHash: {receipt.subjectHash}<br />
              subjectUri: {receipt.subjectUri}
            </div>
          </li>
          <li>
            <span className="font-medium text-[var(--text)]">3 · Send value 0.</span> Confirm only if this is a real demand
            signal you want recorded. DataBard does not reward or compensate these transactions.
          </li>
        </ol>
      </section>

      <section className="mt-8" aria-labelledby="replicate">
        <h2 id="replicate" className="text-sm font-semibold">Replicate the interface check</h2>
        <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
          This is the exact read-only request shape used for the receipt. A different result is a finding and should be
          reported with time, network location, and response evidence.
        </p>
        <pre className="mt-3 overflow-x-auto border border-[var(--border)] bg-[var(--surface)] p-4 font-mono text-[11px] leading-relaxed text-[var(--text)]">{curlCommand}</pre>
      </section>

      <section className="mt-8 border border-[var(--border)] bg-[var(--surface)] px-5 py-5" aria-labelledby="caveats">
        <h2 id="caveats" className="text-sm font-semibold">Scope and caveats</h2>
        <ul className="mt-3 flex flex-col gap-2 text-xs leading-relaxed text-[var(--text-muted)]">
          {evidence.methodology.caveats.map((caveat) => <li key={caveat}>{caveat}</li>)}
        </ul>
        <p className="mt-4 text-xs leading-relaxed text-[var(--text-muted)]">
          Methodology <code>{evidence.methodology.version}</code> · runner <code>{evidence.methodology.runner}</code> · scorer{" "}
          <code>{evidence.methodology.scorer}</code> · payments allowed: {evidence.methodology.paymentsAllowed ? "yes" : "no"}
        </p>
      </section>

      <section className="mt-8 border border-[var(--border)] bg-[var(--surface)] px-5 py-5" aria-labelledby="badge">
        <h2 id="badge" className="text-sm font-semibold">README badge</h2>
        <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
          Providers may link this measured interface receipt. The badge is evidence-linked; it is not an endorsement mark.
        </p>
        <img src={badgeUrl} alt={`DataBard Probe receipt badge for ${receipt.service}`} className="mt-4 h-5" />
        <pre className="mt-4 overflow-x-auto border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-[11px] text-[var(--text)]">{badgeMarkdown}</pre>
      </section>
    </>
  );
}
