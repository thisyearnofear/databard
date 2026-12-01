"use client";

import { useMemo, useState } from "react";
import { endpointToMcpSubjectUri, probeSubjectHash } from "@/lib/probe-request";
import { PROBE_RECEIPT_REGISTRY_ADDRESS, PROBE_RECEIPT_REGISTRY_WRITE_URL } from "@/lib/probe-receipt-chain";
import { PixelIcon } from "@/components/dither-kit";

type Preset = {
  service: string;
  subjectUri: string;
  subjectHash: string;
};

export function ProbeRequestHelper({ presets }: { presets: Preset[] }) {
  const [endpointInput, setEndpointInput] = useState("");
  const [subjectUri, setSubjectUri] = useState("");
  const [copied, setCopied] = useState<string | null>(null);

  const derived = useMemo(() => {
    if (!subjectUri.trim()) return null;
    try {
      return { subjectHash: probeSubjectHash(subjectUri), error: null as string | null };
    } catch (error) {
      return { subjectHash: null, error: error instanceof Error ? error.message : "Invalid subject URI." };
    }
  }, [subjectUri]);

  const conversionError = useMemo(() => {
    if (!endpointInput.trim()) return null;
    try {
      endpointToMcpSubjectUri(endpointInput);
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : "Invalid endpoint.";
    }
  }, [endpointInput]);

  const agentPrompt = useMemo(() => {
    if (!subjectUri.trim() || derived?.error || !derived?.subjectHash) return "";
    return [
      `On BNB Smart Chain (chain ID 56), call requestProbe(bytes32,string) on the verified ProbeReceiptRegistry contract at ${PROBE_RECEIPT_REGISTRY_ADDRESS} with value 0 BNB.`,
      `Use exactly these two arguments:`,
      ``,
      `subjectHash: ${derived.subjectHash}`,
      `subjectUri: ${subjectUri}`,
      ``,
      `This records my request for a free interface-health measurement of that service. The call is zero-value: do not send any payment, transfer, approval, or signature beyond this one contract call. The resulting receipt is published publicly at databard.persidian.com/probe/agent-id within minutes.`,
    ].join("\n");
  }, [subjectUri, derived]);

  function useEndpoint() {
    try {
      setSubjectUri(endpointToMcpSubjectUri(endpointInput));
    } catch {
      // The validation message is already rendered beside the input.
    }
  }

  async function copy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      window.setTimeout(() => setCopied((current) => current === label ? null : current), 1600);
    } catch {
      setCopied(null);
    }
  }

  return (
    <section className="mt-8 border border-[var(--accent)]/40 bg-[var(--accent)]/5 px-5 py-5" aria-labelledby="request-probe">
      <h2 id="request-probe" className="flex items-center gap-2 text-sm font-semibold">
        <PixelIcon name="wallet" size={14} className="text-[var(--accent)]" />
        Request a Probe measurement
      </h2>
      <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
        Agent ID holders can record demand for measurement of any service they actually care about — not only the
        measured cohort. This helper only derives the exact subject hash in your browser. It does not connect a wallet,
        sign, broadcast, or send the endpoint to DataBard.
      </p>

      {presets.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {presets.map((preset) => (
            <button
              key={preset.subjectHash}
              type="button"
              onClick={() => { setEndpointInput(""); setSubjectUri(preset.subjectUri); }}
              className="min-h-11 rounded border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-mono text-[11px] text-[var(--text)] hover:border-[var(--accent)]"
            >
              use {preset.service}
            </button>
          ))}
        </div>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
        <label className="block">
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">Public MCP endpoint or exact subject URI</span>
          <input
            value={endpointInput}
            onChange={(event) => setEndpointInput(event.target.value)}
            placeholder="https://service.example/api/mcp"
            className="mt-1 min-h-11 w-full border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-mono text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
          />
        </label>
        <button
          type="button"
          onClick={useEndpoint}
          disabled={!endpointInput.trim() || Boolean(conversionError)}
          className="mt-5 min-h-11 rounded border border-[var(--accent)] px-4 py-2 font-mono text-xs text-[var(--accent)] disabled:cursor-not-allowed disabled:border-[var(--border)] disabled:text-[var(--text-muted)]"
        >
          derive subject
        </button>
      </div>
      {conversionError && <p className="mt-2 text-xs text-[var(--danger)]">{conversionError}</p>}

      <label className="mt-4 block">
        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">subjectUri — edit until it exactly names what you want measured</span>
        <textarea
          value={subjectUri}
          onChange={(event) => setSubjectUri(event.target.value)}
          rows={2}
          placeholder="probe:mcp:https://service.example/api/mcp"
          className="mt-1 w-full border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-mono text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
        />
      </label>

      {derived?.error && <p className="mt-2 text-xs text-[var(--danger)]">{derived.error}</p>}
      {derived?.subjectHash && (
        <div className="mt-4 border border-[var(--border)] bg-[var(--surface)] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">BscScan Write Contract inputs</span>
            <a href={PROBE_RECEIPT_REGISTRY_WRITE_URL} target="_blank" rel="noopener noreferrer" className="font-mono text-[11px] text-[var(--accent)] hover:underline">
              open verified write interface ↗
            </a>
          </div>
          <dl className="mt-3 grid gap-3">
            <div>
              <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">subjectHash</dt>
              <dd className="mt-1 break-all font-mono text-[11px] text-[var(--text)]">{derived.subjectHash}</dd>
            </div>
            <div>
              <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">subjectUri</dt>
              <dd className="mt-1 break-all font-mono text-[11px] text-[var(--text)]">{subjectUri}</dd>
            </div>
            <div>
              <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">to / value</dt>
              <dd className="mt-1 break-all font-mono text-[11px] text-[var(--text)]">{PROBE_RECEIPT_REGISTRY_ADDRESS} / 0 BNB</dd>
            </div>
          </dl>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => copy("hash", derived.subjectHash as string)} className="min-h-11 rounded border border-[var(--border)] px-3 py-2 font-mono text-[11px] text-[var(--text)]">
              {copied === "hash" ? "hash copied" : "copy hash"}
            </button>
            <button type="button" onClick={() => copy("uri", subjectUri)} className="min-h-11 rounded border border-[var(--border)] px-3 py-2 font-mono text-[11px] text-[var(--text)]">
              {copied === "uri" ? "subject copied" : "copy subjectUri"}
            </button>
          </div>

          <div className="mt-4 border border-[var(--accent)]/40 bg-[var(--accent)]/5 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--accent)]">One prompt to your agent</span>
              <button type="button" onClick={() => copy("prompt", agentPrompt)} className="min-h-11 rounded border border-[var(--accent)] px-3 py-2 font-mono text-[11px] text-[var(--accent)]">
                {copied === "prompt" ? "prompt copied" : "copy agent prompt"}
              </button>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
              Paste this into Binance AI Pro (Developer Mode) or any agent that transacts for the wallet holding your
              Agent ID. It carries the exact subject you derived above — review it before confirming.
            </p>
            <pre className="mt-2 max-h-36 overflow-y-auto whitespace-pre-wrap break-all border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-mono text-[11px] leading-relaxed text-[var(--text)]">{agentPrompt}</pre>
          </div>
        </div>
      )}

      <p className="mt-4 text-[11px] leading-relaxed text-[var(--text-muted)]">
        To record the signal: open the verified write interface, connect the wallet that holds your Agent ID on BNB
        Smart Chain, paste both inputs into <code>requestProbe</code>, and send value 0. Do this only for real demand;
        there is no reward, compensation, payment, approval, token transfer, review, or endorsement attached.
      </p>
      <p className="mt-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
        Automated measurement is deliberately narrow: public HTTPS MCP endpoints on the standard HTTPS port. Private
        addresses, embedded credentials, non-MCP subjects, non-standard ports, and malformed subjects are rejected in
        the public request-loop status instead of being probed.
      </p>
    </section>
  );
}
