#!/usr/bin/env tsx
/**
 * Read-only adoption-gate counter for ProbeReceiptRegistry requestProbe calls.
 * Scans ProbeRequested events on BSC and reports unique requester addresses.
 * It never transacts and never uses publisher credentials.
 *
 * Usage:
 *   tsx scripts/count-probe-requests.mts
 *   BSC_RPC_URL=https://bsc-rpc.publicnode.com tsx scripts/count-probe-requests.mts --from-block 136797646
 */

const REGISTRY = "0x32cd41A9F61615d60d8c71a9b6F1a27e5fA7c314";
const DEPLOYMENT_BLOCK = 136797646;
const PROBE_REQUESTED_EVENT =
  "0xb48d18a26b3a8bba853f13c4f32f30cc60081c80b1125e4efbc815f6af997222";
const HAS_AGENT_ID_SELECTOR = "0x4eab3ef2";
const MAX_LOG_RANGE = 9500;

const KNOWN_SUBJECTS: Record<string, string> = {
  "0xfc6f66571e411e9a4050d4169fd0f97099234acdac65f0c93a8efcc86f13382a": "probe:mcp:https://reckon.markets/api/mcp",
  "0x4f75c4b5f06211912738ada95656fc5b929adecfa46e77dc3efa19a3335e8484": "probe:mcp:https://mintbeacon-mcp.wisp.uno/mcp",
  "0x2aa1ccb2fc228980ae622a9ea8787459601c613931de52a38d11da39517b07e6": "probe:mcp:https://pokter.xyz/api/mcp",
};

type Log = {
  blockNumber: `0x${string}`;
  transactionHash: `0x${string}`;
  topics: `0x${string}`[];
};

function argValue(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function rpcCall<T>(rpcUrl: string, method: string, params: unknown[]): Promise<T> {
  const response = await fetch(rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (!response.ok) throw new Error(`${rpcUrl} ${method}: HTTP ${response.status}`);
  const payload = await response.json() as { result?: T; error?: { message?: string } };
  if (payload.error) throw new Error(`${rpcUrl} ${method}: ${payload.error.message || JSON.stringify(payload.error)}`);
  return payload.result as T;
}

function topicAddress(topic: string): string {
  return `0x${topic.slice(-40)}`.toLowerCase();
}

async function main() {
  const rpcUrl = process.env.BSC_RPC_URL || argValue("--rpc") || "https://bsc-rpc.publicnode.com";
  const fromBlock = Number(argValue("--from-block") || DEPLOYMENT_BLOCK);
  if (!Number.isSafeInteger(fromBlock) || fromBlock < 0) throw new Error("invalid --from-block");

  const latestHex = await rpcCall<string>(rpcUrl, "eth_blockNumber", []);
  const latestBlock = Number.parseInt(latestHex, 16);
  const logs: Log[] = [];

  for (let start = fromBlock; start <= latestBlock; start += MAX_LOG_RANGE + 1) {
    const end = Math.min(start + MAX_LOG_RANGE, latestBlock);
    const chunk = await rpcCall<Log[]>(rpcUrl, "eth_getLogs", [{
      address: REGISTRY,
      topics: [PROBE_REQUESTED_EVENT],
      fromBlock: `0x${start.toString(16)}`,
      toBlock: `0x${end.toString(16)}`,
    }]);
    logs.push(...chunk);
  }

  const requesters = new Map<string, {
    address: string;
    requests: number;
    subjects: Set<string>;
    firstBlock: number;
    transactions: string[];
    currentlyHoldsAgentId?: boolean;
  }>();
  const subjectCounts = new Map<string, number>();

  for (const log of logs) {
    if (log.topics.length < 3) continue;
    const subjectHash = log.topics[1].toLowerCase();
    const requester = topicAddress(log.topics[2]);
    const block = Number.parseInt(log.blockNumber, 16);
    const existing = requesters.get(requester) || {
      address: requester,
      requests: 0,
      subjects: new Set<string>(),
      firstBlock: block,
      transactions: [],
    };
    existing.requests += 1;
    existing.subjects.add(subjectHash);
    existing.firstBlock = Math.min(existing.firstBlock, block);
    existing.transactions.push(log.transactionHash);
    requesters.set(requester, existing);
    subjectCounts.set(subjectHash, (subjectCounts.get(subjectHash) || 0) + 1);
  }

  for (const row of requesters.values()) {
    try {
      const data = HAS_AGENT_ID_SELECTOR + row.address.slice(2).padStart(64, "0");
      const result = await rpcCall<string>(rpcUrl, "eth_call", [{ to: REGISTRY, data }, "latest"]);
      row.currentlyHoldsAgentId = BigInt(result) !== 0n;
    } catch {
      row.currentlyHoldsAgentId = undefined;
    }
  }

  const rows = [...requesters.values()]
    .sort((a, b) => a.firstBlock - b.firstBlock)
    .map((row) => ({
      ...row,
      subjects: [...row.subjects].map((hash) => KNOWN_SUBJECTS[hash] || hash),
      transactions: [...new Set(row.transactions)],
    }));

  console.log(JSON.stringify({
    generatedAt: new Date().toISOString(),
    chainId: 56,
    registry: REGISTRY,
    deploymentBlock: DEPLOYMENT_BLOCK,
    scannedFromBlock: fromBlock,
    latestBlock,
    requestEvents: logs.length,
    uniqueRequesters: rows.length,
    adoptionGateTarget: 30,
    adoptionGateProgress: `${Math.min(rows.length, 30)}/30`,
    subjects: [...subjectCounts.entries()].map(([hash, count]) => ({
      subject: KNOWN_SUBJECTS[hash] || hash,
      subjectHash: hash,
      requestEvents: count,
    })),
    requesters: rows,
  }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
