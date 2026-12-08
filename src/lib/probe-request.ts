import { keccak256, stringToHex } from "viem";

export const MAX_PROBE_SUBJECT_URI_BYTES = 512;

/** Best-effort canonical subject for a public MCP endpoint. Users can still edit it before hashing. */
export function endpointToMcpSubjectUri(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) throw new Error("Enter a public MCP endpoint URL.");
  if (trimmed.startsWith("probe:")) {
    assertValidAutomatableMcpSubjectUri(trimmed);
    return trimmed;
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error("Enter a valid https URL or an exact probe: subject URI.");
  }
  if (url.protocol !== "https:") {
    throw new Error("Only https endpoint URLs can be converted.");
  }
  url.hash = "";
  let endpoint = url.toString();
  if (!url.search && endpoint.endsWith("/")) endpoint = endpoint.slice(0, -1);
  const subjectUri = `probe:mcp:${endpoint}`;
  assertValidAutomatableMcpSubjectUri(subjectUri);
  return subjectUri;
}

export function assertValidSubjectUri(subjectUri: string): void {
  const bytes = new TextEncoder().encode(subjectUri).byteLength;
  if (!subjectUri.trim()) throw new Error("subjectUri cannot be empty.");
  if (/[\p{Cc}\p{Cf}]/u.test(subjectUri)) throw new Error("subjectUri cannot contain control or zero-width characters.");
  if (bytes > MAX_PROBE_SUBJECT_URI_BYTES) throw new Error(`subjectUri is ${bytes} bytes; the contract maximum is ${MAX_PROBE_SUBJECT_URI_BYTES}.`);
}

/**
 * Browser-side copy of the request loop's automation boundary. The contract
 * accepts broader strings, but this product path must not prompt users to send
 * subjects the worker will reject — or control text inside an agent prompt.
 */
export function assertValidAutomatableMcpSubjectUri(subjectUri: string): void {
  assertValidSubjectUri(subjectUri);
  const match = subjectUri.match(/^probe:(mcp|a2mcp):(https?:\/\/\S+)$/);
  if (!match) throw new Error("subjectUri must be probe:mcp: followed by an http(s) endpoint.");
  if (match[1] !== "mcp") throw new Error("only MCP subjects are automatable in this version.");
  let url: URL;
  try {
    url = new URL(match[2]);
  } catch {
    throw new Error("subjectUri endpoint is not a valid URL.");
  }
  if (url.protocol !== "https:") throw new Error("automated measurement requires an https endpoint.");
  if (url.username || url.password) throw new Error("endpoint credentials are not allowed.");
  if (url.hash) throw new Error("endpoint fragments are not allowed.");
  if (url.port && url.port !== "443") throw new Error("only the standard HTTPS port is automatable.");
  if (!url.pathname || url.pathname === "/") throw new Error("endpoint must name an MCP path.");
}

export function probeSubjectHash(subjectUri: string): `0x${string}` {
  assertValidAutomatableMcpSubjectUri(subjectUri);
  return keccak256(stringToHex(subjectUri));
}
