export const MAX_OUTBOUND_SPEND_USD = 0.15;
export const PROBE_PAYMENT_NETWORK = "eip155:196";
export const PROBE_PAYMENT_ASSET = "0x779ded0c9e1022225f8e0630b35a9b54be713736";
const ATOMIC_UNITS = 1_000_000;
const MAX_CHALLENGE_BYTES = 16_384;

function usdToAtomic(usd: number): bigint {
  if (!Number.isFinite(usd) || usd < 0 || usd > MAX_OUTBOUND_SPEND_USD) {
    throw new Error("Invalid outbound payment budget");
  }
  return BigInt(Math.floor(usd * ATOMIC_UNITS));
}

export class ProbeSpendBudget {
  private available: bigint;

  constructor(usd = MAX_OUTBOUND_SPEND_USD) {
    this.available = usdToAtomic(usd);
  }

  get remainingAtomic(): bigint {
    return this.available;
  }

  reserve(amount: bigint): boolean {
    if (amount <= BigInt(0) || amount > this.available) return false;
    this.available -= amount;
    return true;
  }

  release(amount: bigint): void {
    this.available += amount;
  }
}

export interface ProbePaymentOptions {
  endpoint: string;
  budget: ProbeSpendBudget;
  maxPriceUsd?: number | null;
  expectedPayTo?: string;
  signal?: AbortSignal;
}

export interface ProbePaymentRequirements {
  scheme: "exact";
  network: "eip155:196";
  asset: string;
  amount: string;
  payTo: string;
  maxTimeoutSeconds: number;
  extra: { name: string; version: string; assetTransferMethod: "eip3009" };
}

export interface ProbePaymentChallenge {
  x402Version: 2;
  resource: { url: string; description: string; mimeType: string };
  accepts: ProbePaymentRequirements[];
}

export interface AuthorizedProbePayment {
  headers: Record<string, string>;
  amountUsd: number;
}

export function selectProbePayment(
  header: string,
  options: ProbePaymentOptions,
): ProbePaymentChallenge | null {
  try {
    if (header.length > Math.ceil(MAX_CHALLENGE_BYTES * 4 / 3) + 4) return null;
    const raw = Buffer.from(header, "base64");
    if (raw.length > MAX_CHALLENGE_BYTES) return null;
    const challenge = JSON.parse(raw.toString("utf8"));
    const endpoint = new URL(options.endpoint);
    if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password || endpoint.hash) return null;
    if (challenge?.x402Version !== 2 || !Array.isArray(challenge.accepts) || challenge.accepts.length > 20) return null;
    if (typeof challenge.resource?.url !== "string" || new URL(challenge.resource.url).href !== endpoint.href) return null;
    if (options.maxPriceUsd != null && (!Number.isFinite(options.maxPriceUsd) || options.maxPriceUsd < 0)) return null;
    const maximum = options.maxPriceUsd == null
      ? options.budget.remainingAtomic
      : usdToAtomic(Math.min(options.maxPriceUsd, MAX_OUTBOUND_SPEND_USD));
    const accepted: ProbePaymentRequirements[] = [];
    for (const requirement of challenge.accepts) {
      if (requirement?.scheme !== "exact" || requirement.network !== PROBE_PAYMENT_NETWORK) continue;
      if (typeof requirement.asset !== "string" || requirement.asset.toLowerCase() !== PROBE_PAYMENT_ASSET) continue;
      if (typeof requirement.amount !== "string" || !/^[1-9]\d{0,77}$/.test(requirement.amount)) continue;
      const amount = BigInt(requirement.amount);
      if (amount > maximum || amount > options.budget.remainingAtomic) continue;
      if (typeof requirement.payTo !== "string" || !/^0x[\da-fA-F]{40}$/.test(requirement.payTo) || /^0x0{40}$/i.test(requirement.payTo)) continue;
      if (options.expectedPayTo && requirement.payTo.toLowerCase() !== options.expectedPayTo.toLowerCase()) continue;
      if (!Number.isInteger(requirement.maxTimeoutSeconds) || requirement.maxTimeoutSeconds <= 0 || requirement.maxTimeoutSeconds > 300) continue;
      if (requirement.extra?.assetTransferMethod && requirement.extra.assetTransferMethod !== "eip3009") continue;
      accepted.push({
        scheme: "exact", network: PROBE_PAYMENT_NETWORK, asset: PROBE_PAYMENT_ASSET,
        amount: requirement.amount, payTo: requirement.payTo,
        maxTimeoutSeconds: requirement.maxTimeoutSeconds,
        extra: { name: "USD₮0", version: "1", assetTransferMethod: "eip3009" },
      });
    }
    accepted.sort((a, b) => BigInt(a.amount) < BigInt(b.amount) ? -1 : BigInt(a.amount) > BigInt(b.amount) ? 1 : 0);
    if (!accepted.length) return null;
    return {
      x402Version: 2,
      resource: { url: endpoint.href, description: "DataBard outbound probe", mimeType: "application/json" },
      accepts: [accepted[0]],
    };
  } catch {
    return null;
  }
}

export async function authorizeProbePayment(
  header: string,
  options: ProbePaymentOptions,
  sign: (challenge: ProbePaymentChallenge) => Promise<Record<string, string> | null>,
): Promise<AuthorizedProbePayment | null> {
  const signal = options.signal ?? AbortSignal.timeout(15_000);
  if (signal.aborted) return null;
  const challenge = selectProbePayment(header, options);
  if (!challenge) return null;
  const amount = BigInt(challenge.accepts[0].amount);
  if (!options.budget.reserve(amount)) return null;
  let onAbort: (() => void) | undefined;
  try {
    const headers = await Promise.race([
      sign(challenge),
      new Promise<never>((_resolve, reject) => {
        onAbort = () => reject(new Error("Payment signing timed out"));
        signal.addEventListener("abort", onAbort, { once: true });
        if (signal.aborted) onAbort();
      }),
    ]);
    if (!headers || signal.aborted) {
      options.budget.release(amount);
      return null;
    }
    // Keep the reservation once a signature can leave the signer; an HTTP error does not prove non-settlement.
    return { headers, amountUsd: Number(amount) / ATOMIC_UNITS };
  } catch {
    options.budget.release(amount);
    return null;
  } finally {
    if (onAbort) signal.removeEventListener("abort", onAbort);
  }
}
