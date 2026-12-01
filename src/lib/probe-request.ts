import { keccak256, stringToHex } from "viem";

export const MAX_PROBE_SUBJECT_URI_BYTES = 512;

/** Best-effort canonical subject for a public MCP endpoint. Users can still edit it before hashing. */
export function endpointToMcpSubjectUri(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) throw new Error("Enter a public MCP endpoint URL.");
  if (trimmed.startsWith("probe:")) {
    assertValidSubjectUri(trimmed);
    return trimmed;
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error("Enter a valid http(s) URL or an exact probe: subject URI.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Only http(s) endpoint URLs can be converted.");
  }
  url.hash = "";
  let endpoint = url.toString();
  if (!url.search && endpoint.endsWith("/")) endpoint = endpoint.slice(0, -1);
  const subjectUri = `probe:mcp:${endpoint}`;
  assertValidSubjectUri(subjectUri);
  return subjectUri;
}

export function assertValidSubjectUri(subjectUri: string): void {
  const bytes = new TextEncoder().encode(subjectUri).byteLength;
  if (!subjectUri.trim()) throw new Error("subjectUri cannot be empty.");
  if (bytes > MAX_PROBE_SUBJECT_URI_BYTES) throw new Error(`subjectUri is ${bytes} bytes; the contract maximum is ${MAX_PROBE_SUBJECT_URI_BYTES}.`);
}

export function probeSubjectHash(subjectUri: string): `0x${string}` {
  assertValidSubjectUri(subjectUri);
  return keccak256(stringToHex(subjectUri));
}
