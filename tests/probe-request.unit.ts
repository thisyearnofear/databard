import assert from "node:assert/strict";
import { endpointToMcpSubjectUri, probeSubjectHash } from "../src/lib/probe-request";

assert.equal(
  endpointToMcpSubjectUri("https://reckon.markets/api/mcp"),
  "probe:mcp:https://reckon.markets/api/mcp",
);
assert.equal(
  endpointToMcpSubjectUri("probe:mcp:https://pokter.xyz/api/mcp"),
  "probe:mcp:https://pokter.xyz/api/mcp",
);
assert.equal(
  probeSubjectHash("probe:mcp:https://reckon.markets/api/mcp"),
  "0xfc6f66571e411e9a4050d4169fd0f97099234acdac65f0c93a8efcc86f13382a",
);
assert.equal(
  probeSubjectHash("probe:mcp:https://mintbeacon-mcp.wisp.uno/mcp"),
  "0x4f75c4b5f06211912738ada95656fc5b929adecfa46e77dc3efa19a3335e8484",
);
assert.equal(
  probeSubjectHash("probe:mcp:https://pokter.xyz/api/mcp"),
  "0x2aa1ccb2fc228980ae622a9ea8787459601c613931de52a38d11da39517b07e6",
);
assert.throws(() => endpointToMcpSubjectUri("not a url"), /valid http/);
assert.throws(() => probeSubjectHash(""), /empty/);
console.log("probe-request: subject derivation and known hashes passed");
