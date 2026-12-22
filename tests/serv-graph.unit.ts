/**
 * Deterministic unit tests for the SERV Graph review client.
 * No network: fetch is stubbed. Run with: tsx tests/serv-graph.unit.ts
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SERV_BASE_URL,
  buildProbeGraphPayload,
  parseServGraphText,
  reviewProbeVerdict,
  servGraphConfig,
  servGraphEnabled,
} from "../src/lib/serv-graph";

const env = {
  SERV_GRAPH_ENABLED: "1",
  SERV_GRAPH_ID: "gr_test123",
  SERV_API_KEY: "sk-test",
};

const input = {
  question: "I need a reliable on-chain token-price feed",
  ranked: [
    { rank: 1, name: "Doxa", score: 88, label: "good" },
    { rank: 2, name: "CheapFeed", score: 41, label: "poor" },
  ],
  keyFindings: ["Top pick: Doxa — 88/100 (good)"],
  nextStep: "Pay Doxa (https://doxa.example/feed).",
};

describe("servGraphConfig", () => {
  it("is null when the flag is off", () => {
    assert.equal(servGraphConfig({ ...env, SERV_GRAPH_ENABLED: "0" }), null);
    assert.equal(servGraphConfig({}), null);
  });

  it("is null when graph id or api key is missing", () => {
    assert.equal(servGraphConfig({ ...env, SERV_GRAPH_ID: "" }), null);
    assert.equal(servGraphConfig({ ...env, SERV_API_KEY: "  " }), null);
  });

  it("returns defaults and trims a trailing slash from the base url", () => {
    const cfg = servGraphConfig(env);
    assert.ok(cfg);
    assert.equal(cfg.graphId, "gr_test123");
    assert.equal(cfg.apiKey, "sk-test");
    assert.equal(cfg.baseUrl, DEFAULT_SERV_BASE_URL);
    assert.equal(cfg.timeoutMs, 20000);
    assert.equal(
      servGraphConfig({ ...env, SERV_BASE_URL: "https://example.test/v1/" })?.baseUrl,
      "https://example.test/v1"
    );
    assert.equal(servGraphConfig({ ...env, SERV_GRAPH_TIMEOUT_MS: "5000" })?.timeoutMs, 5000);
    assert.equal(servGraphConfig({ ...env, SERV_GRAPH_TIMEOUT_MS: "nope" })?.timeoutMs, 20000);
  });

  it("servGraphEnabled mirrors config presence", () => {
    assert.equal(servGraphEnabled(env), true);
    assert.equal(servGraphEnabled({ ...env, SERV_GRAPH_ENABLED: "false" }), false);
  });
});

describe("buildProbeGraphPayload", () => {
  it("sends the structured verdict as pure JSON in instructions", () => {
    const payload = buildProbeGraphPayload("gr_test123", input);
    assert.equal(payload.model, "gr_test123");
    assert.ok(typeof payload.instructions === "string");
    const parsed = JSON.parse(payload.instructions as string);
    assert.deepEqual(parsed, {
      question: input.question,
      ranked: input.ranked,
      keyFindings: input.keyFindings,
      nextStep: input.nextStep,
    });
    assert.equal("messages" in payload, false);
    assert.equal("input" in payload, false);
    assert.ok(typeof payload.max_output_tokens === "number");
  });

  it("sends question as null when absent", () => {
    const { question: _omit, ...withoutQuestion } = input;
    const payload = buildProbeGraphPayload("gr_test123", withoutQuestion);
    const parsed = JSON.parse(payload.instructions as string);
    assert.equal(parsed.question, null);
  });
});

describe("parseServGraphText", () => {
  it("reads output_text", () => {
    assert.equal(parseServGraphText({ output_text: "  Trust Doxa.  " }), "Trust Doxa.");
  });

  it("reads output[].content[].text", () => {
    assert.equal(
      parseServGraphText({
        output: [
          { type: "message", content: [{ type: "output_text", text: "Line one." }] },
          { type: "message", content: [{ type: "text", text: "Line two." }] },
        ],
      }),
      "Line one.\nLine two."
    );
  });

  it("falls back to chat-completions choices", () => {
    assert.equal(
      parseServGraphText({ choices: [{ message: { content: "Trust Doxa." } }] }),
      "Trust Doxa."
    );
  });

  it("unwraps a JSON review object from the graph output schema", () => {
    assert.equal(
      parseServGraphText({ output_text: JSON.stringify({ review: "Trust Doxa at 88/100." }) }),
      "Trust Doxa at 88/100."
    );
  });

  it("returns null on empty or malformed payloads", () => {
    assert.equal(parseServGraphText(null), null);
    assert.equal(parseServGraphText({ output_text: "   " }), null);
    assert.equal(parseServGraphText({ output: [] }), null);
  });
});

describe("reviewProbeVerdict", () => {
  it("is null and does not call fetch when unconfigured", async () => {
    let called = false;
    const fetchImpl = (async () => {
      called = true;
      return new Response("{}", { status: 200 });
    }) as unknown as typeof fetch;
    const result = await reviewProbeVerdict(input, {
      env: { SERV_GRAPH_ENABLED: "0" },
      fetchImpl,
    });
    assert.equal(result, null);
    assert.equal(called, false);
  });

  it("posts to /responses with bearer auth and returns the review", async () => {
    let url = "";
    let init: RequestInit | undefined;
    const fetchImpl = (async (u: string | URL | Request, i?: RequestInit) => {
      url = String(u);
      init = i;
      return new Response(
        JSON.stringify({ output_text: "Trust Doxa; CheapFeed is reachable but weak." }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }) as unknown as typeof fetch;
    const result = await reviewProbeVerdict(input, { env, fetchImpl });
    assert.ok(result);
    assert.equal(result.graphId, "gr_test123");
    assert.equal(result.review, "Trust Doxa; CheapFeed is reachable but weak.");
    assert.ok(result.latencyMs >= 0);
    assert.equal(url, `${DEFAULT_SERV_BASE_URL}/responses`);
    const headers = init?.headers as Record<string, string>;
    assert.equal(headers.authorization, "Bearer sk-test");
  });

  it("fails open on non-2xx responses", async () => {
    const fetchImpl = (async () =>
      new Response("nope", { status: 500 })) as unknown as typeof fetch;
    assert.equal(await reviewProbeVerdict(input, { env, fetchImpl }), null);
  });

  it("fails open when fetch throws or payload has no text", async () => {
    const throwing = (async () => {
      throw new Error("network down");
    }) as unknown as typeof fetch;
    assert.equal(await reviewProbeVerdict(input, { env, fetchImpl: throwing }), null);
    const empty = (async () =>
      new Response("{}", { status: 200 })) as unknown as typeof fetch;
    assert.equal(await reviewProbeVerdict(input, { env, fetchImpl: empty }), null);
  });
});
