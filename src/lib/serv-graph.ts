/**
 * OpenServ SERV Graph client — optional, advisory review for DataBard Probe.
 *
 * The deterministic probe scorer stays authoritative. When a SERV Graph is
 * configured, it reviews the ranked verdict + question and returns a short
 * analyst note attached as `graphReview`. The graph can never change scores,
 * ordering, payment outcomes, or attestation.
 *
 * Feature-flagged and fail-open:
 *   SERV_GRAPH_ENABLED=1
 *   SERV_GRAPH_ID=gr_...            (graph id from the OpenServ console)
 *   SERV_API_KEY=...                (OpenServ inference API key)
 *   SERV_BASE_URL=https://inference-api.openserv.ai/v1
 *   SERV_GRAPH_TIMEOUT_MS=20000
 *
 * OpenServ graph invocation quirk (same as Elcaro's client): graph input goes
 * in `instructions`; ordinary chat `messages` are ignored, and the initial
 * call omits `input`. Responses-API shape: POST {base}/responses.
 */

export const DEFAULT_SERV_BASE_URL = "https://inference-api.openserv.ai/v1";
export const DEFAULT_SERV_GRAPH_TIMEOUT_MS = 20_000;
const DEFAULT_MAX_OUTPUT_TOKENS = 700;

export interface ServGraphConfig {
  graphId: string;
  apiKey: string;
  baseUrl: string;
  timeoutMs: number;
}

export interface ProbeGraphInput {
  question?: string;
  ranked: Array<{ rank: number; name: string; score: number; label: string }>;
  keyFindings: string[];
  nextStep: string;
}

export interface ServGraphReview {
  graphId: string;
  review: string;
  latencyMs: number;
}

function truthy(value: string | undefined): boolean {
  return (value ?? "").trim().toLowerCase() === "1" ||
    (value ?? "").trim().toLowerCase() === "true";
}

/**
 * Read SERV Graph settings from the environment. Returns null unless the flag
 * is on and both the graph id and API key are present.
 */
export function servGraphConfig(
  env: Record<string, string | undefined> = process.env
): ServGraphConfig | null {
  if (!truthy(env.SERV_GRAPH_ENABLED)) return null;
  const graphId = (env.SERV_GRAPH_ID ?? "").trim();
  const apiKey = (env.SERV_API_KEY ?? "").trim();
  if (!graphId || !apiKey) return null;
  const timeoutRaw = Number.parseInt(env.SERV_GRAPH_TIMEOUT_MS ?? "", 10);
  return {
    graphId,
    apiKey,
    baseUrl: (env.SERV_BASE_URL ?? DEFAULT_SERV_BASE_URL).replace(/\/$/, ""),
    timeoutMs: Number.isFinite(timeoutRaw) && timeoutRaw > 0 ? timeoutRaw : DEFAULT_SERV_GRAPH_TIMEOUT_MS,
  };
}

export function servGraphEnabled(
  env: Record<string, string | undefined> = process.env
): boolean {
  return servGraphConfig(env) !== null;
}

/**
 * Build the Responses-API payload. The structured probe verdict goes into
 * `instructions` because OpenServ graphs ignore ordinary user messages.
 */
export function buildProbeGraphPayload(
  graphId: string,
  input: ProbeGraphInput
): Record<string, unknown> {
  const payloadJson = JSON.stringify(
    {
      question: input.question ?? null,
      ranked: input.ranked,
      keyFindings: input.keyFindings,
      nextStep: input.nextStep,
    },
    null,
    2
  );
  const instructions = [
    "You are reviewing a DataBard Probe verdict about agent-service quality.",
    "The deterministic scores and ranking are authoritative; do not recompute or contradict them.",
    "In 2-4 short sentences, explain which service the caller should trust and why, and name any caveat visible in the data (unreachable services, unconfirmed payments, cheap-but-poor options).",
    "Input JSON:",
    payloadJson,
  ].join("\n\n");
  return {
    model: graphId,
    instructions,
    max_output_tokens: DEFAULT_MAX_OUTPUT_TOKENS,
  };
}

/**
 * Extract assistant text from a Responses-API payload. Handles `output_text`
 * and the `output[].content[].text` array; falls back to chat-completions
 * shape for proxy compatibility. Returns null when no text is present.
 */
export function parseServGraphText(payload: unknown): string | null {
  const raw = extractRawText(payload);
  if (!raw) return null;
  // Graph output schemas commonly return a JSON object, e.g. {"review": "..."}.
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const rec = parsed as Record<string, unknown>;
      if (typeof rec.review === "string" && rec.review.trim()) return rec.review.trim();
    }
  } catch {
    // Plain-text output — return as-is.
  }
  return raw;
}

function extractRawText(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const p = payload as Record<string, unknown>;
  if (typeof p.output_text === "string" && p.output_text.trim()) {
    return p.output_text.trim();
  }
  if (Array.isArray(p.output)) {
    const parts: string[] = [];
    for (const item of p.output) {
      if (!item || typeof item !== "object") continue;
      const content = (item as Record<string, unknown>).content;
      if (!Array.isArray(content)) continue;
      for (const c of content) {
        if (!c || typeof c !== "object") continue;
        const rec = c as Record<string, unknown>;
        const text = rec.text ?? rec.output_text;
        if (typeof text === "string" && text.trim()) parts.push(text.trim());
      }
    }
    if (parts.length > 0) return parts.join("\n").trim();
  }
  if (Array.isArray(p.choices) && p.choices.length > 0) {
    const msg = (p.choices[0] as Record<string, unknown> | undefined)?.message;
    if (msg && typeof msg === "object") {
      const content = (msg as Record<string, unknown>).content;
      if (typeof content === "string" && content.trim()) return content.trim();
    }
  }
  return null;
}

/**
 * Ask the configured SERV Graph to review a probe verdict. Fail-open: returns
 * null on any config/transport/API/parse failure so the paid probe response is
 * never blocked or degraded by the optional graph.
 */
export async function reviewProbeVerdict(
  input: ProbeGraphInput,
  deps: {
    env?: Record<string, string | undefined>;
    fetchImpl?: typeof fetch;
  } = {}
): Promise<ServGraphReview | null> {
  const config = servGraphConfig(deps.env ?? process.env);
  if (!config) return null;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  try {
    const res = await fetchImpl(`${config.baseUrl}/responses`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(buildProbeGraphPayload(config.graphId, input)),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const payload: unknown = await res.json();
    const review = parseServGraphText(payload);
    if (!review) return null;
    return { graphId: config.graphId, review, latencyMs: Date.now() - started };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
