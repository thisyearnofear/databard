import Link from "next/link";
import type { AgentIdReceipt, AgentIdUnmeasuredProject } from "@/lib/agent-id-receipts";
import { scoreTextClass, scoreTintClass } from "@/lib/product/score-tone";
import { PixelIcon } from "@/components/dither-kit";
import { PROBE_RECEIPT_REGISTRY_ADDRESS, PROBE_RECEIPT_REGISTRY_URL } from "@/lib/probe-receipt-chain";
import { ProbeRequestHelper } from "@/components/probe/ProbeRequestHelper";
import type { ProbeRequestLoopRecord, ProbeRequestLoopStatus } from "@/lib/probe-request-loop";
import { EvidenceSeam } from "@/components/evidence/EvidenceSeam";
import { EvidenceTrail } from "@/components/evidence/EvidenceTrail";
import { PaperPeel } from "@/components/evidence/PaperPeel";
import { seedFromString } from "@/lib/dither-field";

function formatUtc(timestampSeconds: number): string {
  return new Date(timestampSeconds * 1000).toUTCString();
}

function labelClass(label: AgentIdUnmeasuredProject["label"]): string {
  if (label === "machine-readable") return "border-[var(--accent)]/50 text-[var(--accent)]";
  if (label === "unreachable") return "border-[var(--danger)]/50 text-[var(--danger)]";
  return "border-[var(--border)] text-[var(--text-muted)]";
}

function requestStatusClass(status: ProbeRequestLoopStatus): string {
  if (status === "published") return "border-[var(--success)]/50 text-[var(--success)]";
  if (status === "queued") return "border-[var(--warning)]/50 text-[var(--warning)]";
  if (status === "failed") return "border-[var(--danger)]/50 text-[var(--danger)]";
  return "border-[var(--border)] text-[var(--text-muted)]";
}

function shortHash(value: string): string {
  return value.length > 14 ? `${value.slice(0, 8)}…${value.slice(-6)}` : value;
}

export function AgentIdIndexView({
  receipts,
  unmeasured,
  requestLoop = [],
}: {
  receipts: AgentIdReceipt[];
  unmeasured: AgentIdUnmeasuredProject[];
  requestLoop?: ProbeRequestLoopRecord[];
}) {
  const healthy = receipts.filter((receipt) => receipt.statusLabel === "healthy").length;
  const verified = receipts.filter((receipt) => receipt.hashVerified).length;
  const latestCheckedAt = receipts.reduce((latest, receipt) => Math.max(latest, receipt.checkedAt), 0);
  const machineReadable = unmeasured.filter((project) => project.label === "machine-readable").length;

  return (
    <>
      <EvidenceTrail
        active="compute"
        observeHref="/agents"
        computeLabel="Agent ID index"
        sealLabel="BNB registry"
        sealHref={PROBE_RECEIPT_REGISTRY_URL}
        checkHref="/verify"
        className="mb-4"
      />
      <div className="mt-6 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-[var(--border)] pb-3 font-mono text-[10px] uppercase tracking-[0.22em] text-[var(--text-muted)]">
        <span>Public accounting — Agent ID services</span>
        <span>Measured evidence · verified BNB registry</span>
      </div>
      <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--accent)]">
        BNB Chain · Probe Receipts
      </p>
      <h1 className="mt-2 text-[28px] font-extrabold tracking-tight sm:text-[34px]">
        Which Agent ID services answer before money moves?
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
        {receipts.length} public MCP interfaces measured with median-of-5 <code>tools/list</code> checks.
        Latest observation: {latestCheckedAt ? formatUtc(latestCheckedAt) : "the first validation run"}.
      </p>
      <PaperPeel label="Scope and limits" surface="agent_id_index" section="scope_limits" className="mt-3">
        <p className="pb-3 text-xs leading-relaxed text-[var(--text-muted)]">
          Every hash-linked receipt below is interface-health evidence — not a review, not an endorsement,
          and not proof of paid-output correctness. The checks do not invoke paid tools.
        </p>
      </PaperPeel>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          [receipts.length, "measured services", "var(--text)"],
          [healthy, "healthy interfaces", "var(--success)"],
          [verified, "hash-verified receipts", "var(--accent)"],
          [machineReadable, "machine-readable unmeasured", "var(--text-muted)"],
        ].map(([value, label, color]) => (
          <div key={label as string} className="border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
            <div className="font-display text-3xl font-bold tabular-nums" style={{ color: color as string }}>
              {value as number}
            </div>
            <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">
              {label as string}
            </div>
          </div>
        ))}
      </div>

      <section className="mt-10" aria-labelledby="measured-receipts">
        <div className="flex items-center justify-between gap-4">
          <h2 id="measured-receipts" className="flex items-center gap-2 text-sm font-semibold">
            <PixelIcon name="chain" size={14} className="text-[var(--accent)]" />
            Measured receipts
          </h2>
          <a href="/probe/receipts/manifest.json" className="font-mono text-[11px] text-[var(--accent)] hover:underline">
            machine manifest →
          </a>
        </div>
        <ol className="mt-4 flex flex-col gap-3">
          {receipts.map((receipt) => (
            <li key={receipt.slug} className="border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
              <Link href={`/probe/agent-id/${receipt.slug}`} className="no-underline">
                <div className="flex items-start gap-4">
                  <span className={`w-12 shrink-0 font-display text-3xl font-bold tabular-nums ${scoreTextClass(receipt.score)}`}>
                    {receipt.score}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-[var(--text)]">{receipt.service}</h3>
                      <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] ${scoreTintClass(receipt.score)}`}>
                        {receipt.statusLabel}
                      </span>
                      <span className={`rounded border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] ${receipt.hashVerified ? "border-[var(--success)]/50 text-[var(--success)]" : "border-[var(--danger)]/50 text-[var(--danger)]"}`}>
                        {receipt.hashVerified ? "hash verified" : "hash mismatch"}
                      </span>
                    </div>
                    <p className="mt-1 break-all font-mono text-xs text-[var(--text-muted)]">{receipt.evidence.subject.endpoint}</p>
                    <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
                      median {receipt.evidence.measurement.latencyMs}ms · {receipt.evidence.measurement.sampleCount ?? 1} samples ·{" "}
                      {receipt.evidence.metrics.toolCount ?? "—"} tools · HTTP {receipt.evidence.measurement.statusCode} · checked{" "}
                      {formatUtc(receipt.checkedAt)}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-[var(--text)]">{receipt.evidence.assessment.summary}</p>
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <EvidenceSeam
        height={56}
        seed={seedFromString(receipts[0]?.evidenceHash ?? "agent-id-index-seam")}
        hash={receipts[0]?.evidenceHash}
        label="Receipt boundary"
      />

      <section className="mt-6 border border-[var(--success)]/40 bg-[var(--success)]/10 px-5 py-4" aria-labelledby="registry-state">
        <h2 id="registry-state" className="flex items-center gap-2 text-sm font-semibold">
          <PixelIcon name="check" size={14} className="text-[var(--success)]" />
          Verified registry live — receipts anchored
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
          The BNB Chain <a href={PROBE_RECEIPT_REGISTRY_URL} target="_blank" rel="noopener noreferrer" className="text-[var(--accent)] hover:underline">ProbeReceiptRegistry source is verified on BscScan</a>:
          <code className="break-all"> {PROBE_RECEIPT_REGISTRY_ADDRESS}</code>. The measured receipts on this page are anchored by publisher transactions linked from each detail page. Nothing on this
          page requires a wallet, approval, payment, or signature. Agent ID holders interact only if they independently
          choose to request a future measurement; the optional fast path uses injected-wallet confirmation with no QR or pairing login.
        </p>
      </section>

      <ProbeRequestHelper surface="index" presets={receipts.map((receipt) => ({
        service: receipt.service,
        subjectUri: receipt.subjectUri,
        subjectHash: receipt.subjectHash,
      }))} />

      <section className="mt-6 border border-[var(--border)] bg-[var(--surface)] px-5 py-4" aria-labelledby="request-loop">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="request-loop" className="flex items-center gap-2 text-sm font-semibold">
            <PixelIcon name="chain" size={14} className="text-[var(--accent)]" />
            Request loop status
          </h2>
          <a href="/api/probe/agent-id/requests" className="font-mono text-[11px] text-[var(--accent)] hover:underline">
            machine status →
          </a>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
          New <code>ProbeRequested</code> events are scanned from the registry, validated conservatively, measured only
          when they name public HTTPS MCP endpoints, and then anchored by the publisher. Unsupported or unsafe subjects
          are labelled rather than silently dropped.
        </p>
        {requestLoop.length === 0 ? (
          <p className="mt-3 border border-[var(--border)] px-3 py-3 text-xs text-[var(--text-muted)]">
            No external <code>requestProbe</code> events have been seen yet. The first valid request will appear here
            with its measurement state.
          </p>
        ) : (
          <ol className="mt-3 flex flex-col gap-2">
            {requestLoop.slice(0, 8).map((request) => (
              <li key={request.subjectHash} className="border border-[var(--border)] px-3 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] ${requestStatusClass(request.status)}`}>
                    {request.status}
                  </span>
                  <span className="break-all font-mono text-xs text-[var(--text)]">{request.endpoint || request.subjectUri}</span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
                  {request.totalRequests} request{request.totalRequests === 1 ? "" : "s"} from {request.requesters.length} holder{request.requesters.length === 1 ? "" : "s"} ·
                  last requested {new Date(request.lastRequestedAt * 1000).toUTCString()}
                  {request.publishTx ? (
                    <>
                      {" · published "}
                      <a href={`https://bscscan.com/tx/${request.publishTx}`} target="_blank" rel="noopener noreferrer" className="text-[var(--accent)] hover:underline">
                        {shortHash(request.publishTx)}
                      </a>
                    </>
                  ) : null}
                  {request.receiptSlug ? (
                    <>
                      {" · "}
                      <Link href={`/probe/agent-id/${request.receiptSlug}`} className="text-[var(--accent)] hover:underline">
                        receipt
                      </Link>
                    </>
                  ) : null}
                </p>
                {request.statusReason ? (
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">{request.statusReason}</p>
                ) : null}
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="mt-10" aria-labelledby="unmeasured-projects">
        <h2 id="unmeasured-projects" className="flex items-center gap-2 text-sm font-semibold">
          <PixelIcon name="search" size={14} className="text-[var(--accent)]" />
          In the first-cohort inventory, but not scored
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
          Probe does not invent coverage. Machine-readable projects are labelled for what they publish; contract-only
          projects remain unmeasured until they expose a service interface or request a measurement.
        </p>
        <ol className="mt-4 grid gap-2 sm:grid-cols-2">
          {unmeasured.map((project) => (
            <li key={project.name} className="border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <a href={project.href} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-[var(--text)] hover:text-[var(--accent)]">
                  {project.name} ↗
                </a>
                <span className={`rounded border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] ${labelClass(project.label)}`}>
                  {project.label}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">{project.note}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-10 border border-[var(--border)] bg-[var(--surface)] px-5 py-5" aria-labelledby="anchoring-model">
        <h2 id="anchoring-model" className="flex items-center gap-2 text-sm font-semibold">
          <PixelIcon name="lock" size={14} className="text-[var(--accent)]" />
          How anchoring works
        </h2>
        <ol className="mt-4 grid gap-3 text-xs leading-relaxed text-[var(--text-muted)] sm:grid-cols-3">
          <li>
            <span className="font-medium text-[var(--text)]">1 · Agent ID holders request.</span> A holder sends one
            zero-value <code>requestProbe</code> call. That is demand for measurement, never a user-submitted score.
          </li>
          <li>
            <span className="font-medium text-[var(--text)]">2 · DataBard measures.</span> The runner sends the published
            read-only request, records latency/status/schema evidence, and keeps the exact bytes hash-linked.
          </li>
          <li>
            <span className="font-medium text-[var(--text)]">3 · The publisher anchors.</span> Only the immutable publisher
            can write the measured receipt. Arbitrary reviews and owner-controlled scores are outside the design.
          </li>
        </ol>
      </section>

      <section className="mt-12 border-t-2 border-[var(--border)] pt-6" aria-labelledby="methodology">
        <h2 id="methodology" className="text-sm font-semibold">Methodology — what these receipts do and do not prove</h2>
        <ul className="mt-4 flex flex-col gap-3 text-xs leading-relaxed text-[var(--text-muted)]">
          <li>
            <span className="font-medium text-[var(--text)]">Median of five, still short-window.</span>{" "}
            Each service was probed once per round in round-robin order. The representative evidence is the median-latency
            sample and the receipt carries every sample. This reduces single-shot cold-start noise; it is not an uptime guarantee.
          </li>
          <li>
            <span className="font-medium text-[var(--text)]">Interface health only.</span>{" "}
            The request is MCP <code>tools/list</code>. It proves the interface answered and advertised tools/schemas at
            measurement time. It does not invoke tools, verify paid outputs, audit contracts, or assess operators.
          </li>
          <li>
            <span className="font-medium text-[var(--text)]">Byte-exact evidence.</span>{" "}
            The canonical JSON bytes are sha256-hashed, then bound to the subject in the registry commitment as
            <code> keccak256(abi.encode(subjectHash, contentHash))</code>. Detail pages show the verification state before
            the commitment is checked.
          </li>
          <li>
            <span className="font-medium text-[var(--text)]">Re-checkable.</span>{" "}
            Every detail page publishes the exact endpoint and request body. If your replication differs, that is a finding —
            the record should be corrected rather than defended.
          </li>
        </ul>
      </section>
    </>
  );
}
