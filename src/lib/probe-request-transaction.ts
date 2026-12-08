import { encodeFunctionData, type Address, type Hex } from "viem";
import { PROBE_RECEIPT_REGISTRY_ADDRESS } from "./probe-receipt-chain";

export const BSC_CHAIN_ID_HEX = "0x38";
export const BSC_CHAIN_PARAMS = {
  chainId: BSC_CHAIN_ID_HEX,
  chainName: "BNB Smart Chain",
  nativeCurrency: { name: "BNB", symbol: "BNB", decimals: 18 },
  rpcUrls: ["https://bsc-dataseed.binance.org"],
  blockExplorerUrls: ["https://bscscan.com"],
} as const;

export const PROBE_RECEIPT_REGISTRY_ABI = [
  {
    type: "function",
    name: "requestProbe",
    stateMutability: "nonpayable",
    inputs: [
      { name: "subjectHash", type: "bytes32" },
      { name: "subjectUri", type: "string" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "hasAgentId",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "bool" }],
  },
] as const;

export function requestProbeCallData(subjectHash: Hex, subjectUri: string): Hex {
  return encodeFunctionData({
    abi: PROBE_RECEIPT_REGISTRY_ABI,
    functionName: "requestProbe",
    args: [subjectHash, subjectUri],
  });
}

export function buildRequestProbeTransaction({
  from,
  subjectHash,
  subjectUri,
}: {
  from: Address;
  subjectHash: Hex;
  subjectUri: string;
}) {
  return {
    from,
    to: PROBE_RECEIPT_REGISTRY_ADDRESS as Address,
    data: requestProbeCallData(subjectHash, subjectUri),
    value: "0x0",
  } as const;
}

export function hasAgentIdCallData(account: Address): Hex {
  return encodeFunctionData({
    abi: PROBE_RECEIPT_REGISTRY_ABI,
    functionName: "hasAgentId",
    args: [account],
  });
}
