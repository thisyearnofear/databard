import { it } from "node:test";
import assert from "node:assert/strict";
import {
  bayerThreshold,
  parseCssColorToRgb,
  rgba,
  snapPx,
} from "../src/lib/evidence-surface";
import {
  isInternalTransitionHref,
  surfaceForPath,
  transitionForRoute,
} from "../src/lib/evidence-transitions";
import {
  buildLayerHref,
  parseEvidenceLayer,
} from "../src/lib/evidence-layer";

const FALLBACK = { r: 1, g: 2, b: 3 };

it("parseCssColorToRgb parses 6- and 3-digit hex", () => {
  assert.deepEqual(parseCssColorToRgb("#8b5cf6", FALLBACK), { r: 139, g: 92, b: 246 });
  assert.deepEqual(parseCssColorToRgb("#abc", FALLBACK), { r: 170, g: 187, b: 204 });
  assert.deepEqual(parseCssColorToRgb("  #A0B1C2  ", FALLBACK), { r: 160, g: 177, b: 194 });
});

it("parseCssColorToRgb parses rgb()/rgba() and falls back on junk", () => {
  assert.deepEqual(parseCssColorToRgb("rgb(10, 20, 30)", FALLBACK), { r: 10, g: 20, b: 30 });
  assert.deepEqual(parseCssColorToRgb("rgba(10 20 30 / 0.5)", FALLBACK), { r: 10, g: 20, b: 30 });
  assert.deepEqual(parseCssColorToRgb("not a color", FALLBACK), FALLBACK);
  assert.deepEqual(parseCssColorToRgb("", FALLBACK), FALLBACK);
});

it("bayerThreshold is periodic 4x4 in (0,1) with the classic matrix corners", () => {
  assert.equal(bayerThreshold(0, 0), (0 + 0.5) / 16);
  assert.equal(bayerThreshold(3, 0), (10 + 0.5) / 16);
  assert.equal(bayerThreshold(0, 3), (15 + 0.5) / 16);
  assert.equal(bayerThreshold(4, 0), bayerThreshold(0, 0));
  assert.equal(bayerThreshold(-1, -1), bayerThreshold(3, 3));
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const t = bayerThreshold(x, y);
      assert.ok(t > 0 && t < 1, `threshold ${t} in range`);
    }
  }
});

it("rgba clamps alpha and snapPx snaps to the device pixel grid", () => {
  assert.equal(rgba({ r: 1, g: 2, b: 3 }, 2), "rgba(1,2,3,1.000)");
  assert.equal(rgba({ r: 1, g: 2, b: 3 }, -1), "rgba(1,2,3,0.000)");
  assert.equal(rgba({ r: 1, g: 2, b: 3 }, 0.5), "rgba(1,2,3,0.500)");
  assert.equal(snapPx(10.26, 2), 10.5);
  assert.equal(snapPx(10.26, 1), 10);
});

it("surfaceForPath maps public routes to surfaces", () => {
  assert.equal(surfaceForPath("/"), "home");
  assert.equal(surfaceForPath("/earn"), "reports-index");
  assert.equal(surfaceForPath("/earn/catoff"), "report-detail");
  assert.equal(surfaceForPath("/superteam"), "report-detail");
  assert.equal(surfaceForPath("/verify"), "verify");
  assert.equal(surfaceForPath("/verify/evidence"), "verify");
  assert.equal(surfaceForPath("/agents"), "agents");
  assert.equal(surfaceForPath("/probe"), "probe");
  assert.equal(surfaceForPath("/probe/agent-id"), "probe");
  assert.equal(surfaceForPath("/protocol"), "connect");
  assert.equal(surfaceForPath("/onchain"), "connect");
  assert.equal(surfaceForPath("/privacy"), "other");
});

it("transitionForRoute returns none for external, mailto, and same-route hrefs", () => {
  assert.equal(transitionForRoute("/", "https://example.com"), "none");
  assert.equal(transitionForRoute("/", "http://example.com"), "none");
  assert.equal(transitionForRoute("/", "mailto:a@b.c"), "none");
  assert.equal(transitionForRoute("/", ""), "none");
  assert.equal(transitionForRoute("/earn", "/earn"), "none");
  assert.equal(transitionForRoute("/earn/catoff", "/earn/catoff"), "none");
  // query-only moves on the same surface (evidence layers, filters) stay instant
  assert.equal(transitionForRoute("/earn/catoff", "/earn/catoff?layer=receipt"), "none");
  assert.equal(transitionForRoute("/earn/catoff?layer=receipt", "/earn/catoff?layer=method"), "none");
});

it("transitionForRoute honors the connect-intent query and mapped route pairs", () => {
  // ?start=connect forces the connect surface regardless of path
  assert.equal(transitionForRoute("/earn/catoff", "/?start=connect&workspace=teams"), "paper-peel");
  assert.equal(transitionForRoute("/", "/?start=connect"), "paper-peel");
  // report -> verify is a receipt scan
  assert.equal(transitionForRoute("/earn/catoff", "/verify?report=%2Fearn%2Fcatoff"), "receipt-scan");
  assert.equal(transitionForRoute("/superteam", "/verify?report=%2Fsuperteam"), "receipt-scan");
  // agents -> probe is an agent scan
  assert.equal(transitionForRoute("/agents", "/probe/agent-id"), "agent-scan");
  assert.equal(transitionForRoute("/agents", "/probe"), "agent-scan");
  // reports index -> report detail is a paper peel
  assert.equal(transitionForRoute("/earn", "/earn/catoff"), "paper-peel");
  // verify -> report detail peels back to the artifact
  assert.equal(transitionForRoute("/verify", "/earn/catoff"), "paper-peel");
  // unmapped internal pairs default to dither-resolve
  assert.equal(transitionForRoute("/privacy", "/terms"), "dither-resolve");
});

it("isInternalTransitionHref admits only same-site non-API paths", () => {
  assert.equal(isInternalTransitionHref("/earn"), true);
  assert.equal(isInternalTransitionHref("/verify?report=%2Fearn%2Fx"), true);
  assert.equal(isInternalTransitionHref("/api/mcp/tools"), false);
  assert.equal(isInternalTransitionHref("//evil.example/x"), false);
  assert.equal(isInternalTransitionHref("https://example.com"), false);
  assert.equal(isInternalTransitionHref("#local-anchor"), false);
  assert.equal(isInternalTransitionHref(""), false);
});

it("parseEvidenceLayer normalizes, falls back, and respects the allowed set", () => {
  assert.equal(parseEvidenceLayer("receipt"), "receipt");
  assert.equal(parseEvidenceLayer("  METHOD "), "method");
  assert.equal(parseEvidenceLayer(null), "claim");
  assert.equal(parseEvidenceLayer("bogus"), "claim");
  assert.equal(parseEvidenceLayer("raw", ["claim", "method"]), "claim");
  assert.equal(parseEvidenceLayer("bogus", ["receipt"], "receipt"), "receipt");
  assert.equal(parseEvidenceLayer(undefined, ["method", "raw"]), "method");
});

it("buildLayerHref sets, preserves, drops, and re-appends query state", () => {
  // Non-default layer is written, existing params preserved
  assert.equal(
    buildLayerHref("/earn/catoff", "?foo=1&layer=method", "receipt"),
    "/earn/catoff?foo=1&layer=receipt",
  );
  // Default layer removes the param entirely
  assert.equal(buildLayerHref("/earn/catoff", "?layer=receipt&foo=1", "claim"), "/earn/catoff?foo=1");
  assert.equal(buildLayerHref("/earn/catoff", "?layer=receipt", "claim"), "/earn/catoff");
  // Leading-? optional; hash appended verbatim
  assert.equal(buildLayerHref("/verify", "report=%2Fearn%2Fx", "raw", "claim", "#checks"), "/verify?report=%2Fearn%2Fx&layer=raw#checks");
  // Custom default means a different layer is "free"
  assert.equal(buildLayerHref("/probe/agent-id", "", "claim", "receipt"), "/probe/agent-id?layer=claim");
  assert.equal(buildLayerHref("/probe/agent-id", "?layer=claim", "receipt", "receipt"), "/probe/agent-id");
});
