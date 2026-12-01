#!/usr/bin/env tsx
/**
 * Read-only deployment readiness check for the BNB ProbeReceiptRegistry.
 * Prints the derived publisher address, balance, gas estimate, and missing
 * prerequisites. Never prints key material and never broadcasts.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPublicClient, formatEther, http, isAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bsc } from "viem/chains";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DEPLOY_GAS_ESTIMATE = 940_000n;

function readEnvFile(name: string, filename: string): string {
  try {
    const text = fs.readFileSync(path.join(ROOT, filename), "utf8");
    for (const line of text.split("\n")) {
      const match = line.match(/^([A-Za-z0-9_]+)=(.*)$/);
      if (match && match[1] === name) return match[2].trim().replace(/^"|"$/g, "");
    }
  } catch {
    // ignore
  }
  return "";
}

function readEnv(name: string, fallback = ""): string {
  if (process.env[name]) return process.env[name] as string;
  return readEnvFile(name, ".env.local") || readEnvFile(name, ".env") || fallback;
}

const deployerKey = readEnv("PROBE_RECEIPTS_DEPLOYER_PK");
const publisherKey = readEnv("PROBE_RECEIPTS_PUBLISHER_PK");
const deploymentKey = deployerKey || publisherKey;
const registryAddress = readEnv("PROBE_RECEIPTS_REGISTRY_ADDRESS") || readEnv("PROBE_RECEIPT_REGISTRY_ADDRESS");
const rpcUrl = readEnv("BSC_RPC_URL", "https://bsc-rpc.publicnode.com");
const missing: string[] = [];
const output: Record<string, unknown> = {
  generatedAt: new Date().toISOString(),
  chainId: 56,
  rpcUrl,
  registryAddress: registryAddress || null,
  bscscanApiKeyPresent: Boolean(readEnv("BSCSCAN_API_KEY")),
  deployerKeyPresent: Boolean(deployerKey),
  publisherKeyPresent: Boolean(publisherKey),
  keySource: deployerKey ? (publisherKey ? "deployer+publisher" : "deployer") : (publisherKey ? "publisher-as-deployer" : "missing"),
};

if (!readEnv("BSCSCAN_API_KEY")) missing.push("BSCSCAN_API_KEY");
if (!registryAddress) missing.push("PROBE_RECEIPTS_REGISTRY_ADDRESS (expected until deployment)");
else if (!isAddress(registryAddress)) missing.push("PROBE_RECEIPTS_REGISTRY_ADDRESS is invalid");

if (!deploymentKey) {
  missing.push("PROBE_RECEIPTS_DEPLOYER_PK or PROBE_RECEIPTS_PUBLISHER_PK");
} else {
  const account = privateKeyToAccount(deploymentKey as `0x${string}`);
  if (deployerKey && publisherKey) {
    const publisherAccount = privateKeyToAccount(publisherKey as `0x${string}`);
    output.deployerAndPublisherSameAddress = publisherAccount.address === account.address;
    if (publisherAccount.address !== account.address) missing.push("deployer and publisher keys derive different addresses");
  }
  const client = createPublicClient({ chain: bsc, transport: http(rpcUrl) });
  const [balance, gasPrice] = await Promise.all([
    client.getBalance({ address: account.address }),
    client.getGasPrice(),
  ]);
  const estimatedCost = gasPrice * DEPLOY_GAS_ESTIMATE;
  output.publisherAddress = account.address;
  output.publisherBalanceWei = balance.toString();
  output.publisherBalanceBnb = formatEther(balance);
  output.gasPriceWei = gasPrice.toString();
  output.estimatedDeployGas = DEPLOY_GAS_ESTIMATE.toString();
  output.estimatedDeployCostBnb = formatEther(estimatedCost);
  output.publisherFundedForDeploy = balance >= estimatedCost;
  if (balance < estimatedCost) missing.push(`fund publisher with at least ${formatEther(estimatedCost)} BNB plus margin`);
}

output.readyToDeploy = Boolean(deploymentKey) && output.publisherFundedForDeploy === true && output.deployerAndPublisherSameAddress !== false;
output.readyToDeployAndVerify = output.readyToDeploy && output.bscscanApiKeyPresent === true;
output.readyToPublishReceipts = Boolean(registryAddress && isAddress(registryAddress) && publisherKey && output.publisherFundedForDeploy === true);
output.missing = missing;
console.log(JSON.stringify(output, null, 2));
