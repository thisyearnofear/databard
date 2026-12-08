"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { decodeFunctionResult, type Address, type Hex } from "viem";
import { endpointToMcpSubjectUri, probeSubjectHash } from "@/lib/probe-request";
import { PROBE_RECEIPT_REGISTRY_ADDRESS, PROBE_RECEIPT_REGISTRY_WRITE_URL } from "@/lib/probe-receipt-chain";
import {
  BSC_CHAIN_ID_HEX,
  BSC_CHAIN_PARAMS,
  PROBE_RECEIPT_REGISTRY_ABI,
  buildRequestProbeTransaction,
  hasAgentIdCallData,
} from "@/lib/probe-request-transaction";
import { track } from "@/lib/track";
import type { EventType } from "@/lib/events";
import { PixelIcon } from "@/components/dither-kit";

type Preset = {
  service: string;
  subjectUri: string;
  subjectHash: string;
};

type Eip1193Provider = {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
};

type ProviderDetection = "checking" | "found" | "missing";
type Eligibility = "idle" | "checking" | "holder" | "not-holder" | "unknown";
type TxState = "idle" | "sending" | "submitted" | "success" | "reverted" | "error";

function hasRequest(value: unknown): value is Eip1193Provider {
  return typeof value === "object" && value !== null && typeof (value as { request?: unknown }).request === "function";
}

function providerFlag(value: unknown, flag: string): boolean {
  return typeof value === "object" && value !== null && (value as Record<string, unknown>)[flag] === true;
}

function detectInjectedProvider(): Eip1193Provider | null {
  if (typeof window === "undefined") return null;
  const binanceWallet = (window as { binancew3w?: unknown }).binancew3w;
  const binanceEthereum = typeof binanceWallet === "object" && binanceWallet !== null
    ? (binanceWallet as { ethereum?: unknown }).ethereum
    : null;
  if (hasRequest(binanceEthereum)) return binanceEthereum;
  const ethereum = (window as { ethereum?: unknown }).ethereum;
  if (!hasRequest(ethereum)) return null;
  const providers = (ethereum as { providers?: unknown }).providers;
  if (Array.isArray(providers)) {
    const candidates = providers.filter(hasRequest);
    return candidates.find((candidate) => providerFlag(candidate, "isBinance") || providerFlag(candidate, "isBinanceWallet")) ?? candidates[0] ?? null;
  }
  return ethereum;
}

function rpcErrorCode(error: unknown): number | null {
  if (typeof error !== "object" || error === null) return null;
  const code = (error as { code?: unknown }).code;
  return typeof code === "number" ? code : null;
}

function firstAccount(value: unknown): Address | null {
  if (!Array.isArray(value)) return null;
  const first = value[0];
  return typeof first === "string" && /^0x[0-9a-fA-F]{40}$/.test(first) ? first as Address : null;
}

function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

function shortHash(value: string): string {
  return value.length > 14 ? `${value.slice(0, 8)}…${value.slice(-6)}` : value;
}

export function ProbeRequestHelper({
  presets,
  initialSubjectUri,
  surface = "index",
  fixedSubject = false,
}: {
  presets: Preset[];
  initialSubjectUri?: string;
  surface?: string;
  fixedSubject?: boolean;
}) {
  const [endpointInput, setEndpointInput] = useState("");
  const [subjectUri, setSubjectUri] = useState(initialSubjectUri ?? "");
  const [copied, setCopied] = useState<string | null>(null);
  const [provider, setProvider] = useState<Eip1193Provider | null>(null);
  const [providerDetection, setProviderDetection] = useState<ProviderDetection>("checking");
  const [account, setAccount] = useState<Address | null>(null);
  const [chainId, setChainId] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [eligibility, setEligibility] = useState<Eligibility>("idle");
  const [eligibilityNonce, setEligibilityNonce] = useState(0);
  const [txState, setTxState] = useState<TxState>("idle");
  const [txHash, setTxHash] = useState<Hex | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const confirmationTracked = useRef<string | null>(null);
  const prefillTracked = useRef(false);

  const derived = useMemo(() => {
    if (!subjectUri.trim()) return null;
    try {
      return { subjectHash: probeSubjectHash(subjectUri), error: null as string | null };
    } catch (error) {
      return { subjectHash: null, error: error instanceof Error ? error.message : "Invalid subject URI." };
    }
  }, [subjectUri]);
  const subjectHash = derived?.subjectHash ?? null;

  const conversionError = useMemo(() => {
    if (!endpointInput.trim()) return null;
    try {
      endpointToMcpSubjectUri(endpointInput);
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : "Invalid endpoint.";
    }
  }, [endpointInput]);

  const subjectKind = fixedSubject || presets.some((preset) => preset.subjectUri === subjectUri) ? "preset" : "custom";
  const onBsc = chainId?.toLowerCase() === BSC_CHAIN_ID_HEX;

  const agentPrompt = useMemo(() => {
    if (!subjectUri.trim() || derived?.error || !subjectHash) return "";
    return [
      `On BNB Smart Chain (chain ID 56), call requestProbe(bytes32,string) on the verified ProbeReceiptRegistry contract at ${PROBE_RECEIPT_REGISTRY_ADDRESS} with value 0 BNB.`,
      `Use exactly these two arguments:`,
      ``,
      `subjectHash: ${subjectHash}`,
      `subjectUri: ${subjectUri}`,
      ``,
      `This records my request for a free interface-health measurement of that service. The call is zero-value: do not send any payment, transfer, approval, or signature beyond this one contract call. The resulting receipt is published publicly at databard.persidian.com/probe/agent-id after a valid measurement run.`,
    ].join("\n");
  }, [subjectUri, derived, subjectHash]);

  useEffect(() => {
    if (fixedSubject || prefillTracked.current) return;
    try {
      const params = new URLSearchParams(window.location.search);
      const subject = params.get("subject") ?? params.get("subjectUri");
      const endpoint = params.get("endpoint");
      if (subject) {
        setSubjectUri(subject);
        prefillTracked.current = true;
        track("agent_id_subject_derive", { surface, kind: "prefill" });
      } else if (endpoint) {
        setEndpointInput(endpoint);
        try {
          setSubjectUri(endpointToMcpSubjectUri(endpoint));
          prefillTracked.current = true;
          track("agent_id_subject_derive", { surface, kind: "prefill" });
        } catch {
          prefillTracked.current = true;
        }
      }
    } catch {
    }
  }, [fixedSubject, surface]);

  useEffect(() => {
    const initial = detectInjectedProvider();
    if (initial) {
      setProvider(initial);
      setProviderDetection("found");
      return;
    }
    let attempts = 0;
    const timer = window.setInterval(() => {
      attempts += 1;
      const found = detectInjectedProvider();
      if (found) {
        setProvider(found);
        setProviderDetection("found");
        window.clearInterval(timer);
      } else if (attempts >= 5) {
        setProviderDetection("missing");
        window.clearInterval(timer);
      }
    }, 600);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!provider?.on) return;
    const accountsChanged = (...args: unknown[]) => {
      setAccount(firstAccount(args[0]));
    };
    const chainChanged = (...args: unknown[]) => {
      const nextChainId = args[0];
      setChainId(typeof nextChainId === "string" ? nextChainId : null);
    };
    provider.on("accountsChanged", accountsChanged);
    provider.on("chainChanged", chainChanged);
    return () => {
      provider.removeListener?.("accountsChanged", accountsChanged);
      provider.removeListener?.("chainChanged", chainChanged);
    };
  }, [provider]);

  useEffect(() => {
    setTxHash(null);
    setTxState("idle");
    setActionError(null);
    confirmationTracked.current = null;
  }, [account]);

  useEffect(() => {
    if (!provider || !account || !onBsc || !subjectHash) {
      setEligibility("idle");
      return;
    }
    let cancelled = false;
    setEligibility("checking");
    void (async () => {
      try {
        const result = await provider.request({
          method: "eth_call",
          params: [{ to: PROBE_RECEIPT_REGISTRY_ADDRESS, data: hasAgentIdCallData(account) }, "latest"],
        });
        if (cancelled) return;
        const holds = decodeFunctionResult({
          abi: PROBE_RECEIPT_REGISTRY_ABI,
          functionName: "hasAgentId",
          data: result as Hex,
        });
        setEligibility(holds ? "holder" : "not-holder");
      } catch {
        if (!cancelled) setEligibility("unknown");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [provider, account, onBsc, subjectHash, eligibilityNonce]);

  useEffect(() => {
    if (!provider || !txHash) return;
    const activeProvider = provider;
    const activeTxHash = txHash;
    let stopped = false;
    let attempts = 0;
    let timer = 0;

    function trackConfirmation(result: "success" | "reverted") {
      const key = `${activeTxHash}:${result}`;
      if (confirmationTracked.current === key) return;
      confirmationTracked.current = key;
      track("agent_id_request_confirmed", { surface, result, subject: subjectKind });
    }

    async function poll() {
      if (stopped) return;
      attempts += 1;
      try {
        const receipt = await activeProvider.request({ method: "eth_getTransactionReceipt", params: [activeTxHash] });
        if (stopped) return;
        if (typeof receipt === "object" && receipt !== null) {
          const status = (receipt as { status?: unknown }).status;
          if (status === "0x1") {
            setTxState("success");
            trackConfirmation("success");
            return;
          }
          if (status === "0x0") {
            setTxState("reverted");
            trackConfirmation("reverted");
            return;
          }
        }
      } catch {
      }
      if (attempts < 20) timer = window.setTimeout(poll, 3000);
    }

    void poll();
    return () => {
      stopped = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [provider, txHash, surface, subjectKind]);

  function useEndpoint() {
    try {
      setSubjectUri(endpointToMcpSubjectUri(endpointInput));
      track("agent_id_subject_derive", { surface, kind: "endpoint" });
    } catch {
      // The validation message is already rendered beside the input.
    }
  }

  async function copy(label: string, value: string, eventType?: EventType) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      if (eventType) track(eventType, { surface });
      window.setTimeout(() => setCopied((current) => current === label ? null : current), 1600);
    } catch {
      setCopied(null);
    }
  }

  function copyRequestLink() {
    const url = `${window.location.origin}/probe/agent-id?subject=${encodeURIComponent(subjectUri)}#request-probe`;
    void copy("link", url, "agent_id_request_link_copy");
  }

  async function connectWallet() {
    if (!provider) return;
    setConnecting(true);
    setActionError(null);
    try {
      const accounts = await provider.request({ method: "eth_requestAccounts" });
      const first = firstAccount(accounts);
      if (!first) throw new Error("Wallet did not return an account.");
      setAccount(first);
      const nextChainId = await provider.request({ method: "eth_chainId" });
      setChainId(typeof nextChainId === "string" ? nextChainId : null);
      track("agent_id_wallet_connect", { surface, result: "connected" });
    } catch (error) {
      const rejected = rpcErrorCode(error) === 4001;
      setActionError(rejected ? "Wallet connection was rejected before anything was shared." : "The injected wallet could not be connected.");
      track("agent_id_wallet_connect", { surface, result: rejected ? "rejected" : "error" });
    } finally {
      setConnecting(false);
    }
  }

  async function switchToBsc() {
    if (!provider) return;
    setSwitching(true);
    setActionError(null);
    try {
      try {
        await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: BSC_CHAIN_ID_HEX }] });
      } catch (error) {
        if (rpcErrorCode(error) !== 4902) throw error;
        await provider.request({ method: "wallet_addEthereumChain", params: [BSC_CHAIN_PARAMS] });
      }
      const nextChainId = await provider.request({ method: "eth_chainId" });
      setChainId(typeof nextChainId === "string" ? nextChainId : null);
    } catch (error) {
      const rejected = rpcErrorCode(error) === 4001;
      setActionError(rejected ? "The chain switch was rejected; no transaction was sent." : "The wallet could not switch to BNB Smart Chain.");
    } finally {
      setSwitching(false);
    }
  }

  async function sendProbeRequest() {
    if (!provider || !account || !subjectHash || !onBsc) return;
    setTxState("sending");
    setTxHash(null);
    setActionError(null);
    confirmationTracked.current = null;
    try {
      const transaction = buildRequestProbeTransaction({ from: account, subjectHash, subjectUri });
      const hash = await provider.request({ method: "eth_sendTransaction", params: [transaction] });
      if (typeof hash !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(hash)) throw new Error("Wallet did not return a transaction hash.");
      setTxHash(hash as Hex);
      setTxState("submitted");
      track("agent_id_request_send", { surface, result: "submitted", subject: subjectKind });
    } catch (error) {
      const rejected = rpcErrorCode(error) === 4001;
      setTxState("error");
      setActionError(rejected ? "The zero-value transaction was rejected in the wallet." : "The wallet could not send this transaction. Check the account, chain, and gas balance.");
      track("agent_id_request_send", { surface, result: rejected ? "rejected" : "error", subject: subjectKind });
    }
  }

  const canSend = Boolean(
    provider &&
      account &&
      onBsc &&
      subjectHash &&
      txState !== "sending" &&
      (eligibility === "holder" || eligibility === "unknown"),
  );

  return (
    <section className="mt-8 border border-[var(--accent)]/40 bg-[var(--accent)]/5 px-5 py-5" aria-labelledby="request-probe">
      <h2 id="request-probe" className="flex items-center gap-2 text-sm font-semibold">
        <PixelIcon name="wallet" size={14} className="text-[var(--accent)]" />
        Request a Probe measurement
      </h2>
      <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
        Agent ID holders can record demand for measurement of any service they actually care about — not only the
        measured cohort. Choose the exact subject, review the call, then use either the injected-wallet fast path or
        the Binance AI Pro/BscScan fallback. The subject hash is derived locally in your browser.
      </p>

      {!fixedSubject && presets.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {presets.map((preset) => (
            <button
              key={preset.subjectHash}
              type="button"
              onClick={() => {
                setEndpointInput("");
                setSubjectUri(preset.subjectUri);
                track("agent_id_subject_derive", { surface, kind: "preset" });
              }}
              className="min-h-11 rounded border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-mono text-[11px] text-[var(--text)] hover:border-[var(--accent)]"
            >
              use {preset.service}
            </button>
          ))}
        </div>
      )}

      {!fixedSubject && (
        <>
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
        </>
      )}
      {fixedSubject && (
        <p className="mt-3 border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-muted)]">
          This receipt subject is prefilled. Request a fresh measurement only if you genuinely want this service re-checked.
        </p>
      )}

      {derived?.error && <p className="mt-2 text-xs text-[var(--danger)]">{derived.error}</p>}
      {subjectHash && (
        <div className="mt-4 border border-[var(--border)] bg-[var(--surface)] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">Exact zero-value contract call</span>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={copyRequestLink} className="font-mono text-[11px] text-[var(--accent)] hover:underline">
                {copied === "link" ? "request link copied" : "copy request link"}
              </button>
              <a href={PROBE_RECEIPT_REGISTRY_WRITE_URL} target="_blank" rel="noopener noreferrer" className="font-mono text-[11px] text-[var(--accent)] hover:underline">
                verified write interface ↗
              </a>
            </div>
          </div>
          <dl className="mt-3 grid gap-3">
            <div>
              <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">function</dt>
              <dd className="mt-1 break-all font-mono text-[11px] text-[var(--text)]">requestProbe(bytes32,string)</dd>
            </div>
            <div>
              <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">subjectHash</dt>
              <dd className="mt-1 break-all font-mono text-[11px] text-[var(--text)]">{subjectHash}</dd>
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
            <button type="button" onClick={() => copy("hash", subjectHash)} className="min-h-11 rounded border border-[var(--border)] px-3 py-2 font-mono text-[11px] text-[var(--text)]">
              {copied === "hash" ? "hash copied" : "copy hash"}
            </button>
            <button type="button" onClick={() => copy("uri", subjectUri)} className="min-h-11 rounded border border-[var(--border)] px-3 py-2 font-mono text-[11px] text-[var(--text)]">
              {copied === "uri" ? "subject copied" : "copy subjectUri"}
            </button>
          </div>

          <div className="mt-4 border border-[var(--accent)]/40 bg-[var(--accent)]/5 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--accent)]">Fast path — injected wallet</span>
              {account && <span className="font-mono text-[10px] text-[var(--text-muted)]">{shortAddress(account)}</span>}
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
              Open this page inside the Binance App Web3 wallet browser (Discover/browser, then paste the URL) or another injected
              EVM wallet controlling the Agent ID wallet. Connecting is read-only and uses no QR code, pairing code, approval, or signature. The only write is
              the explicit zero-value transaction shown above.
            </p>

            {providerDetection === "checking" && (
              <p className="mt-3 border border-[var(--border)] px-3 py-2 text-xs text-[var(--text-muted)]">Checking for an injected wallet…</p>
            )}
            {providerDetection === "missing" && (
              <p className="mt-3 border border-[var(--border)] px-3 py-2 text-xs text-[var(--text-muted)]">
                No injected wallet was detected here. Use the Binance AI Pro prompt or the BscScan fallback below.
              </p>
            )}
            {provider && !account && (
              <button type="button" onClick={connectWallet} disabled={connecting} className="mt-3 min-h-11 rounded border border-[var(--accent)] px-4 py-2 font-mono text-xs text-[var(--accent)] disabled:opacity-60">
                {connecting ? "connecting…" : "connect injected wallet"}
              </button>
            )}
            {provider && account && !onBsc && (
              <div className="mt-3">
                <p className="text-xs text-[var(--warning)]">The wallet is not on BNB Smart Chain.</p>
                <button type="button" onClick={switchToBsc} disabled={switching} className="mt-2 min-h-11 rounded border border-[var(--accent)] px-4 py-2 font-mono text-xs text-[var(--accent)] disabled:opacity-60">
                  {switching ? "switching…" : "switch to BNB Smart Chain"}
                </button>
              </div>
            )}
            {provider && account && onBsc && (
              <div className="mt-3">
                {eligibility === "checking" && <p className="text-xs text-[var(--text-muted)]">Checking whether this wallet holds an Agent ID…</p>}
                {eligibility === "holder" && <p className="text-xs text-[var(--success)]">Agent ID holder check passed.</p>}
                {eligibility === "not-holder" && <p className="text-xs text-[var(--danger)]">This connected wallet does not hold an Agent ID, so the contract would reject the request.</p>}
                {eligibility === "unknown" && (
                  <p className="text-xs text-[var(--warning)]">
                    The holder pre-check did not answer. You can still let your wallet simulate the exact call, or{" "}
                    <button type="button" onClick={() => setEligibilityNonce((value) => value + 1)} className="text-[var(--accent)] underline">re-check</button>.
                  </p>
                )}
                <button type="button" onClick={sendProbeRequest} disabled={!canSend} className="mt-2 min-h-11 rounded border border-[var(--accent)] px-4 py-2 font-mono text-xs text-[var(--accent)] disabled:cursor-not-allowed disabled:border-[var(--border)] disabled:text-[var(--text-muted)]">
                  {txState === "sending" ? "confirm in wallet…" : "record zero-value request"}
                </button>
              </div>
            )}
            {actionError && <p className="mt-2 text-xs text-[var(--danger)]">{actionError}</p>}
            {txHash && (
              <p className="mt-3 border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs leading-relaxed text-[var(--text-muted)]">
                Transaction {txState === "success" ? "confirmed" : txState === "reverted" ? "reverted" : "submitted"}:{" "}
                <a href={`https://bscscan.com/tx/${txHash}`} target="_blank" rel="noopener noreferrer" className="font-mono text-[var(--accent)] hover:underline">
                  {shortHash(txHash)} ↗
                </a>
                {txState === "success" ? " The request loop should show it after the next scan." : txState === "submitted" ? " Waiting for confirmation…" : null}
              </p>
            )}
          </div>

          <div className="mt-4 border border-[var(--border)] bg-[var(--surface)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">Fallback — Binance AI Pro prompt</span>
              <button type="button" onClick={() => copy("prompt", agentPrompt, "agent_id_prompt_copy")} className="min-h-11 rounded border border-[var(--accent)] px-3 py-2 font-mono text-[11px] text-[var(--accent)]">
                {copied === "prompt" ? "prompt copied" : "copy agent prompt"}
              </button>
            </div>
            <ol className="mt-3 grid gap-2 text-[11px] leading-relaxed text-[var(--text-muted)] sm:grid-cols-3">
              <li>
                <span className="font-medium text-[var(--text)]">1 · Enable Developer Mode.</span> In the Binance App,
                open the Agentic Wallet management page → Settings, then enable Developer Mode. Binance documents that it
                cannot be enabled from the web or by an agent.
              </li>
              <li>
                <span className="font-medium text-[var(--text)]">2 · Paste the prompt.</span> Open{" "}
                <a href="https://ai.binance.com" target="_blank" rel="noopener noreferrer" className="text-[var(--accent)] hover:underline">Binance AI Pro ↗</a>{" "}
                or the AI surface in the app and paste the exact prompt below.
              </li>
              <li>
                <span className="font-medium text-[var(--text)]">3 · Verify before confirming.</span> The preview must
                show BNB Smart Chain, this registry, <code>requestProbe</code>, the same two arguments, and value 0 BNB.
              </li>
            </ol>
            <pre className="mt-3 max-h-36 overflow-y-auto whitespace-pre-wrap break-all border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-[11px] leading-relaxed text-[var(--text)]">{agentPrompt}</pre>
          </div>
        </div>
      )}

      <p className="mt-4 text-[11px] leading-relaxed text-[var(--text-muted)]">
        Record the signal only for real demand. There is no reward, compensation, payment, approval, token transfer,
        review, or endorsement attached; the only cost is ordinary BNB network gas.
      </p>
      <p className="mt-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
        Automated measurement is deliberately narrow: public HTTPS MCP endpoints on the standard HTTPS port. Private
        addresses, embedded credentials, non-MCP subjects, non-standard ports, and malformed subjects are rejected in
        the public request-loop status instead of being probed.
      </p>
    </section>
  );
}
