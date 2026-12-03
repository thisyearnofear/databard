import assert from "node:assert/strict";
import { test } from "node:test";
import { x402Client, x402HTTPClient } from "@okxweb3/x402-core/client";
import { registerExactEvmScheme } from "@okxweb3/x402-evm/exact/client";
import {
  authorizeProbePayment,
  ProbeSpendBudget,
  PROBE_PAYMENT_ASSET,
  PROBE_PAYMENT_NETWORK,
  selectProbePayment,
  type ProbePaymentChallenge,
} from "../src/lib/probe-payment";

const endpoint = "https://probe.test/service";
const payTo = "0x1111111111111111111111111111111111111111";
const headers = { "PAYMENT-SIGNATURE": "synthetic-test-signature" };
function requirement(overrides: Record<string, unknown> = {}) {
  return {
    scheme: "exact", network: PROBE_PAYMENT_NETWORK, asset: PROBE_PAYMENT_ASSET,
    amount: "5000", payTo, maxTimeoutSeconds: 60,
    extra: { name: "untrusted-domain", version: "99" }, ...overrides,
  };
}
function encode(accepts = [requirement()], overrides: Record<string, unknown> = {}) {
  return Buffer.from(JSON.stringify({
    x402Version: 2, resource: { url: endpoint }, accepts, ...overrides,
  })).toString("base64");
}
function options(maxPriceUsd: number | null = null) {
  return { endpoint, budget: new ProbeSpendBudget(), maxPriceUsd };
}

test("selects only the bounded supported option and fixes the signing domain", () => {
  const selected = selectProbePayment(encode([
    requirement({ network: "eip155:1" }),
    requirement({ amount: "50000000" }),
    requirement({ amount: "10000" }),
    requirement(),
  ], { extensions: { dangerous: "ignored" } }), options());
  assert.equal(selected?.accepts.length, 1);
  assert.equal(selected?.accepts[0].amount, "5000");
  assert.equal(selected?.accepts[0].payTo, payTo);
  assert.deepEqual(selected?.accepts[0].extra, {
    name: "USD₮0", version: "1", assetTransferMethod: "eip3009",
  });
  assert.equal(selected && "extensions" in selected, false);
});

test("rejects unsupported or malformed payment terms before signing", async () => {
  const badRequirements = [
    { network: "eip155:1" }, { network: "x-layer" }, { asset: payTo },
    { scheme: "upto" }, { amount: "-1" }, { amount: "0" }, { amount: "0.005" },
    { amount: 5000 }, { amount: "1e3" }, { amount: "9".repeat(79) },
    { amount: "150001" }, { payTo: "not-an-address" }, { payTo: "0x" + "0".repeat(40) },
    { maxTimeoutSeconds: 301 }, { maxTimeoutSeconds: -1 }, { maxTimeoutSeconds: 1.5 },
    { extra: { assetTransferMethod: "permit2" } },
    { extra: { assetTransferMethod: "other" } },
  ];
  let signed = 0;
  const sign = async () => { signed++; return headers; };
  for (const bad of badRequirements) {
    assert.equal(await authorizeProbePayment(encode([requirement(bad)]), options(), sign), null);
  }
  for (const override of [
    { x402Version: 1 }, { x402Version: "2" }, { resource: { url: "https://other.test/service" } },
    { resource: { url: endpoint + "?changed=1" } }, { resource: null }, { accepts: null },
  ]) {
    assert.equal(await authorizeProbePayment(encode(undefined, override), options(), sign), null);
  }
  assert.equal(await authorizeProbePayment("not-json", options(), sign), null);
  assert.equal(await authorizeProbePayment("a".repeat(30_000), options(), sign), null);
  assert.equal(signed, 0);
});

test("listed price is only an upper limit; the challenge determines the reservation", async () => {
  const opts = options(0.01);
  const payment = await authorizeProbePayment(encode(), opts, async () => headers);
  assert.equal(payment?.amountUsd, 0.005);
  assert.equal(opts.budget.remainingAtomic, BigInt(145000));
  for (const limit of [0, 0.004, -1, NaN, Infinity]) {
    assert.equal(await authorizeProbePayment(encode(), options(limit), async () => headers), null);
  }
  assert.equal(selectProbePayment(encode(), { ...options(), expectedPayTo: "0x" + "2".repeat(40) }), null);
  assert.equal(selectProbePayment(encode(), { ...options(), endpoint: "http://probe.test/service" }), null);
});

test("concurrent authorizations reserve actual atomic amounts before signing", async () => {
  const budget = new ProbeSpendBudget(0.15);
  let release!: () => void;
  const wait = new Promise<void>((resolve) => { release = resolve; });
  let signCount = 0;
  const sign = async () => { signCount++; await wait; return headers; };
  const calls = Array.from({ length: 4 }, () => authorizeProbePayment(
    encode([requirement({ amount: "100000" })]), { endpoint, budget }, sign,
  ));
  assert.equal(signCount, 1);
  assert.equal(budget.remainingAtomic, BigInt(50000));
  release();
  const results = await Promise.all(calls);
  assert.equal(results.filter(Boolean).length, 1);
  assert.equal(results.reduce((total, result) => total + (result?.amountUsd ?? 0), 0), 0.1);
  assert.equal(budget.remainingAtomic, BigInt(50000));
});

test("failed signing refunds but an exposed authorization stays reserved", async () => {
  const opts = options();
  assert.equal(await authorizeProbePayment(encode(), opts, async () => null), null);
  assert.equal(opts.budget.remainingAtomic, BigInt(150000));
  assert.equal(await authorizeProbePayment(encode(), opts, async () => { throw new Error("failure"); }), null);
  assert.equal(opts.budget.remainingAtomic, BigInt(150000));
  const signed = await authorizeProbePayment(encode(), opts, async () => headers);
  assert.deepEqual(signed?.headers, headers);
  assert.equal(opts.budget.remainingAtomic, BigInt(145000));
});

test("aborted or stalled signing cannot expose headers or spend a reservation", async () => {
  const controller = new AbortController();
  const opts = { ...options(), signal: controller.signal };
  let finish!: (value: Record<string, string>) => void;
  const pending = authorizeProbePayment(encode(), opts, () => new Promise((resolve) => { finish = resolve; }));
  assert.equal(opts.budget.remainingAtomic, BigInt(145000));
  controller.abort();
  assert.equal(await pending, null);
  assert.equal(opts.budget.remainingAtomic, BigInt(150000));
  finish(headers);
  let calls = 0;
  assert.equal(await authorizeProbePayment(encode(), opts, async () => { calls++; return headers; }), null);
  assert.equal(calls, 0);
});

test("budget is integer-based and rejects invalid operator caps", () => {
  for (const cap of [-1, NaN, Infinity, 0.150001]) assert.throws(() => new ProbeSpendBudget(cap));
  assert.equal(new ProbeSpendBudget(0.00001).remainingAtomic, BigInt(10));
  assert.equal(new ProbeSpendBudget(0).reserve(BigInt(1)), false);
});

test("installed SDK signs only the sanitized singleton requirements", async () => {
  let typed: { domain: Record<string, unknown>; message: Record<string, unknown> } | undefined;
  const core = new x402Client();
  registerExactEvmScheme(core, {
    networks: [PROBE_PAYMENT_NETWORK],
    signer: {
      address: "0x2222222222222222222222222222222222222222",
      signTypedData: async (input) => {
        typed = input;
        return `0x${"11".repeat(65)}`;
      },
    },
  });
  const client = new x402HTTPClient(core);
  const opts = options();
  let signedChallenge: ProbePaymentChallenge | undefined;
  const result = await authorizeProbePayment(encode([
    requirement({ amount: "50000000", payTo: "0x" + "3".repeat(40) }), requirement(),
  ]), opts, async (challenge) => {
    signedChallenge = challenge;
    return client.encodePaymentSignatureHeader(await client.createPaymentPayload(challenge));
  });
  assert.ok(result);
  assert.equal(signedChallenge?.accepts.length, 1);
  assert.equal(typed?.domain.chainId, 196);
  assert.equal(String(typed?.domain.verifyingContract).toLowerCase(), PROBE_PAYMENT_ASSET);
  assert.equal(typed?.domain.name, "USD₮0");
  assert.equal(typed?.domain.version, "1");
  assert.equal(typed?.message.value, BigInt(5000));
  assert.equal(String(typed?.message.to).toLowerCase(), payTo);
});
