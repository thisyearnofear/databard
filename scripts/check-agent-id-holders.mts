#!/usr/bin/env tsx
/**
 * Read-only Agent ID holder pre-checks for outreach follow-ups.
 *
 * Usage:
 *   tsx scripts/check-agent-id-holders.mts 0xabc... 0xdef...
 *   tsx scripts/check-agent-id-holders.mts holders.csv
 *
 * CSV/TSV lines: label,0xaddress (comments start with #). The script only
 * calls balanceOf on the official BNB Agent ID registry; it never transacts.
 */
import fs from "node:fs";
import { createPublicClient, http, isAddress, parseAbi } from "viem";
import { bsc } from "viem/chains";

const AGENT_ID_REGISTRY = "0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F" as const;
const abi = parseAbi(["function balanceOf(address owner) view returns (uint256)"]);

type Row = { label: string; address: `0x${string}` };

function parseRows(args: string[]): Row[] {
  if (args.length === 1 && fs.existsSync(args[0])) {
    return fs.readFileSync(args[0], "utf8")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#"))
      .map((line, index) => {
        const parts = line.split(/[,\t]/).map((part) => part.trim());
        const address = parts.length === 1 ? parts[0] : parts[1];
        if (!isAddress(address)) throw new Error(`line ${index + 1}: invalid address`);
        return { label: parts.length === 1 ? address : parts[0], address: address as `0x${string}` };
      });
  }
  return args.map((arg) => {
    const [label, maybeAddress] = arg.includes("=") ? arg.split("=", 2) : [arg, arg];
    if (!isAddress(maybeAddress)) throw new Error(`invalid address: ${maybeAddress}`);
    return { label, address: maybeAddress as `0x${string}` };
  });
}

const rows = parseRows(process.argv.slice(2));
if (rows.length === 0) {
  console.error("Usage: tsx scripts/check-agent-id-holders.mts <holders.csv|address|label=address> [...]");
  process.exit(2);
}

const client = createPublicClient({
  chain: bsc,
  transport: http(process.env.BSC_RPC_URL || "https://bsc-rpc.publicnode.com"),
});

const results = [];
for (const row of rows) {
  const balance = await client.readContract({
    address: AGENT_ID_REGISTRY,
    abi,
    functionName: "balanceOf",
    args: [row.address],
  });
  results.push({ ...row, agentIdCount: balance.toString(), holdsAgentId: balance > 0n });
}

console.log(JSON.stringify({
  generatedAt: new Date().toISOString(),
  chainId: 56,
  registry: AGENT_ID_REGISTRY,
  checked: results.length,
  holders: results.filter((row) => row.holdsAgentId).length,
  results,
}, null, 2));
